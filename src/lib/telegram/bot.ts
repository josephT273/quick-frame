import type { Request, Response } from "express";
import sharp from "sharp";
import { Markup, Telegraf } from "telegraf";
import { message } from "telegraf/filters";
import {
  claimPendingGenerationJob,
  createGenerationJobRecord,
  getAdminStats,
  getAppSettings,
  getAssetById,
  getUserByTelegramId,
  listTemplates,
  markGenerationJobCompleted,
  markGenerationJobFailed,
  upsertTelegramUser,
} from "../../db/repository.js";
import type { CompositionLayer } from "../../shared/types.js";
import { composePhoto } from "../image/composer.js";
import { detectImageMimeFromBytes } from "../security/svg-sanitizer.js";
import {
  generateStorageKey,
  readObject,
  saveObject,
} from "../storage/local-storage.js";

let cachedBot: Telegraf | null = null;

const MAX_BOT_UPLOAD_BYTES = 25 * 1024 * 1024;

const HELP_TEXT = [
  "How to Get Your Framed Photo",
  "",
  "1. Send any photo (or uncompressed image file) directly to this chat. JPEG, PNG, or WebP, up to 25 MB.",
  "2. The bot applies the official 15th Anniversary Graduation frame.",
  "3. The bot sends the finished image back to you as a lossless file.",
  "",
  "You do not need to choose a frame or a category. Every photo gets the same official frame.",
  "For the best quality, send the photo as a file, not as a compressed photo.",
  "",
  "Commands:",
  "/help — show these steps",
  "/templates — show the available frame",
  "/about — about Frames",
].join("\n");

function getMiniAppUrl(): string {
  return (
    process.env.TELEGRAM_MINI_APP_URL ||
    process.env.APP_URL ||
    "https://localhost:3000"
  ).replace(/\/$/, "");
}

async function downloadTelegramFile(
  botToken: string,
  filePath: string,
): Promise<Buffer> {
  const url = `https://api.telegram.org/file/bot${botToken}/${filePath}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download Telegram file (${response.status}).`);
  }
  const arrayBuf = await response.arrayBuffer();
  return Buffer.from(arrayBuf);
}

function extFromMime(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

export function getTelegramBot(): Telegraf | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !token.trim()) {
    return null;
  }
  if (cachedBot) return cachedBot;

  const botToken = token.trim();
  const bot = new Telegraf(botToken);

  bot.start(async (ctx) => {
    try {
      if (ctx.from) {
        await upsertTelegramUser({
          id: ctx.from.id,
          first_name: ctx.from.first_name,
          last_name: ctx.from.last_name,
          username: ctx.from.username,
          language_code: ctx.from.language_code,
        });
      }
      const settings = await getAppSettings();

      await ctx.reply(
        `${settings.telegramWelcomeMessage}\n\n📸 Send a photo right here in chat. The bot adds the official frame and sends it back.`,
        Markup.inlineKeyboard([
          [
            Markup.button.callback("Available Templates", "show_templates"),
            Markup.button.callback("Help", "show_help"),
          ],
        ]),
      );
    } catch (error) {
      console.error("Telegram /start handler error:", error);
      await ctx.reply("Welcome to Frames. Please try again in a moment.");
    }
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(HELP_TEXT);
  });

  bot.command("templates", async (ctx) => {
    try {
      const templates = await listTemplates({ category: "GROUP" });
      const active = templates.find((t) => t.isDefault) || templates[0];
      const lines = [
        "The bot uses one official frame for every photo:",
        "",
        active
          ? `• ${active.name} — ${active.description}`
          : "• The official frame is not configured yet.",
      ];
      await ctx.reply(lines.join("\n"));
    } catch (error) {
      console.error("Telegram /templates error:", error);
      await ctx.reply("Unable to load the frame right now.");
    }
  });

  bot.command("about", async (ctx) => {
    const settings = await getAppSettings();
    await ctx.reply(
      `${settings.appName} — ${settings.appTaglineAmharic}\n\nYour original photograph is preserved faithfully at full resolution without AI alteration or cropping.`,
    );
  });

  bot.command("admin", async (ctx) => {
    try {
      const tgId = ctx.from ? String(ctx.from.id) : "";
      const dbUser = tgId ? await getUserByTelegramId(tgId) : null;
      if (!dbUser || dbUser.role !== "ADMIN") {
        await ctx.reply(
          "Administrator access is restricted to authorized accounts.",
        );
        return;
      }
      const stats = await getAdminStats();
      await ctx.reply(
        [
          "Admin Overview:",
          `• Users: ${stats.totalUsers}`,
          `• Total Generations: ${stats.totalGenerations}`,
          `• Single Person: ${stats.singleGenerations}`,
          `• Group Photos: ${stats.groupGenerations}`,
          `• Failed Jobs: ${stats.failedJobs}`,
        ].join("\n"),
        Markup.inlineKeyboard([
          [
            Markup.button.webApp(
              "Open Admin Dashboard",
              `${getMiniAppUrl()}/?view=admin`,
            ),
          ],
        ]),
      );
    } catch (error) {
      console.error("Telegram /admin error:", error);
      await ctx.reply("Could not fetch admin overview.");
    }
  });

  async function handleIncomingImage(params: {
    from?: {
      id: number;
      first_name: string;
      last_name?: string;
      username?: string;
      language_code?: string;
    };
    fileId: string;
    fileSize?: number;
    reply: (
      text: string,
      extra?: ReturnType<typeof Markup.inlineKeyboard>,
    ) => Promise<unknown>;
  }) {
    if (!params.from) return;

    const authUser = await upsertTelegramUser({
      id: params.from.id,
      first_name: params.from.first_name,
      last_name: params.from.last_name,
      username: params.from.username,
      language_code: params.from.language_code,
    });
    if (authUser.status !== "ACTIVE") {
      await params.reply("Your account is currently suspended.");
      return;
    }

    if (params.fileSize && params.fileSize > MAX_BOT_UPLOAD_BYTES) {
      await params.reply(
        "Image is too large (max 25 MB). Please send a smaller file.",
      );
      return;
    }

    const tgFile = await bot.telegram.getFile(params.fileId);
    if (!tgFile.file_path) {
      await params.reply(
        "Could not access the uploaded image from Telegram. Please try again.",
      );
      return;
    }
    if (tgFile.file_size && tgFile.file_size > MAX_BOT_UPLOAD_BYTES) {
      await params.reply(
        "Image is too large (max 25 MB). Please send a smaller file.",
      );
      return;
    }

    const buffer = await downloadTelegramFile(botToken, tgFile.file_path);
    const detectedMime = detectImageMimeFromBytes(buffer);
    if (
      !detectedMime ||
      !["image/jpeg", "image/png", "image/webp"].includes(detectedMime)
    ) {
      await params.reply(
        "Unsupported image format. Please send a JPEG, PNG, or WebP image.",
      );
      return;
    }

    const oriented = await sharp(buffer).rotate().metadata();
    const width = oriented.width ?? 0;
    const height = oriented.height ?? 0;
    if (!width || !height) {
      await params.reply(
        "Could not read image dimensions. Please try a different image.",
      );
      return;
    }

    const storageKey = generateStorageKey("uploads", extFromMime(detectedMime));
    await saveObject(storageKey, buffer);

    const job = await createGenerationJobRecord({
      userId: authUser.id,
      sessionKey: null,
      templateId: null,
      category: "GROUP",
      originalImageKey: storageKey,
      originalWidth: width,
      originalHeight: height,
      outputFormat: "png",
      layers: [],
      status: "PENDING",
    });

    await params.reply("⏳ Applying the official frame...");

    try {
      const templates = await listTemplates({ category: "GROUP" });
      const template = templates.find((t) => t.isDefault) || templates[0];
      if (!template) {
        throw new Error("No active frame template is available.");
      }

      const claimed = await claimPendingGenerationJob(
        job.id,
        template.id,
        "GROUP",
        template.configuration.layers,
      );
      if (!claimed) {
        await params.reply("This photo is already being processed.");
        return;
      }

      const composed = await composePhoto({
        originalPhotoBuffer: buffer,
        layers: template.configuration.layers,
        outputFormat: "png",
        resolveAssetBuffer: async (layer: CompositionLayer) => {
          if (!layer.assetId) return null;
          const asset = await getAssetById(layer.assetId);
          if (!asset || !asset.isActive) return null;
          if (!asset.isPublic && asset.ownerUserId !== authUser.id) {
            return null;
          }
          const buf = await readObject(asset.storageKey);
          return { buffer: buf, mimeType: asset.mimeType };
        },
      });

      const outKey = generateStorageKey("generated", "png");
      await saveObject(outKey, composed.buffer);
      await markGenerationJobCompleted(
        job.id,
        outKey,
        composed.width,
        composed.height,
      );

      const delivery = await sendGeneratedImageToTelegramUser({
        telegramUserId: String(params.from.id),
        buffer: composed.buffer,
        filename: `frames-${job.id}.png`,
        caption: "Frames — Your Framed Photo (Lossless File)",
      });

      if (!delivery.ok) {
        await params.reply(delivery.error);
      } else {
        await params.reply("✅ Frame applied and sent as a lossless file.");
      }
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : "Image compositing failed.";
      await markGenerationJobFailed(job.id, errMsg);
      console.error("Telegram template generation error:", error);
      await params.reply(
        "Could not generate the framed image. Please try sending your photo again.",
      );
    }
  }

  bot.on(message("photo"), async (ctx) => {
    try {
      const photos = ctx.message.photo;
      const largest = photos[photos.length - 1];
      if (!largest) return;
      await handleIncomingImage({
        from: ctx.from,
        fileId: largest.file_id,
        fileSize: largest.file_size,
        reply: (text, extra) => ctx.reply(text, extra),
      });
    } catch (error) {
      console.error("Telegram photo upload error:", error);
      await ctx.reply(
        "Failed to process your photo. Please try sending it again.",
      );
    }
  });

  bot.on(message("document"), async (ctx) => {
    const mime = ctx.message.document.mime_type || "";
    if (!mime.startsWith("image/")) {
      return;
    }
    try {
      await handleIncomingImage({
        from: ctx.from,
        fileId: ctx.message.document.file_id,
        fileSize: ctx.message.document.file_size,
        reply: (text, extra) => ctx.reply(text, extra),
      });
    } catch (error) {
      console.error("Telegram document image upload error:", error);
      await ctx.reply(
        "Failed to process your image file. Please try sending it again.",
      );
    }
  });

  bot.action("show_templates", async (ctx) => {
    await ctx.answerCbQuery();
    const templates = await listTemplates({ category: "GROUP" });
    const active = templates.find((t) => t.isDefault) || templates[0];
    await ctx.reply(
      active
        ? `The bot uses one official frame for every photo:\n• ${active.name} — ${active.description}`
        : "The official frame is not configured yet.",
    );
  });

  bot.action("show_help", async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply(HELP_TEXT);
  });

  cachedBot = bot;
  return bot;
}

export function createTelegramWebhookMiddleware() {
  const bot = getTelegramBot();
  if (!bot) return null;
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  return async (req: Request, res: Response) => {
    if (expectedSecret) {
      const received = req.header("x-telegram-bot-api-secret-token");
      if (received !== expectedSecret) {
        res.status(401).json({ error: "Invalid Telegram webhook secret." });
        return;
      }
    }
    try {
      // Do not pass `res` to handleUpdate so Vercel does not freeze the function
      // on the first answerCbQuery/editMessageText before composition finishes.
      await bot.handleUpdate(req.body);
      if (!res.headersSent) {
        res.status(200).json({ ok: true });
      }
    } catch (error) {
      console.error("Telegram webhook update error:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Webhook processing failed." });
      }
    }
  };
}

/**
 * Sends a generated photograph privately to the authenticated Telegram user
 * as a document (file) to preserve full lossless image quality without Telegram compression.
 */
export async function sendGeneratedImageToTelegramUser(params: {
  telegramUserId: string;
  buffer: Buffer;
  filename: string;
  caption: string;
}): Promise<{ ok: true; method: "document" } | { ok: false; error: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return {
      ok: false,
      error:
        "Telegram Bot token is not configured on the server yet. Your image is still ready to download directly.",
    };
  }

  const chatId = Number(params.telegramUserId);
  if (!Number.isFinite(chatId)) {
    return { ok: false, error: "Invalid Telegram user chat identifier." };
  }

  const MAX_TELEGRAM_DOC_BYTES = 48 * 1024 * 1024;

  if (params.buffer.length > MAX_TELEGRAM_DOC_BYTES) {
    return {
      ok: false,
      error:
        "Generated image exceeds Telegram 50MB upload limit. Please use direct Download.",
    };
  }

  try {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("caption", params.caption);
    const mimeType = params.filename.endsWith(".jpg") ? "image/jpeg" : "image/png";
    form.append(
      "document",
      new Blob([new Uint8Array(params.buffer)], { type: mimeType }),
      params.filename,
    );

    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendDocument`,
      {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(25_000),
      },
    );

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Telegram API ${response.status}: ${text}`);
    }

    return { ok: true, method: "document" };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error("Telegram delivery error:", detail, error);
    return {
      ok: false,
      error: `Could not deliver the file via Telegram (${detail}). Make sure you have started a chat with the bot; your generated image remains available to download.`,
    };
  }
}
