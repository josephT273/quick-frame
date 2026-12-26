import fs from "node:fs/promises";
import path from "node:path";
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
  getGenerationJobById,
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
import {
  buildShareImageUrl,
  buildSharePayload,
  buildStoryShareUrl,
  createShareToken,
  getPublicBaseUrl,
  verifyShareToken,
} from "./share.js";

let cachedBot: Telegraf | null = null;

const MAX_BOT_UPLOAD_BYTES = 25 * 1024 * 1024;

const HELP_TEXT = [
  "How to Get Your Framed Photo",
  "",
  "1. Send any photo (or uncompressed image file) directly to this chat. JPEG, PNG, or WebP, up to 25 MB.",
  "2. The bot applies the official 15th Anniversary Graduation frame.",
  "3. The bot sends the finished image back as a photo with the caption.",
  "4. Tap Share to a group or Share to story to post it.",
  "",
  "After you send the photo, tap Individual photo or Group photo. The bot then applies the right frame.",
  "For the best quality, send the photo as a file, not as a compressed photo.",
  "",
  "Commands:",
  "/help — show these steps",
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

const BOT_USERNAME = "@wkuevasue_bot";

const PHOTO_CAPTION = [
  "እግዚአብሔር ብቻውን መራው፤  ከእርሱም ጋር ሌላ አምላክ አልነበረም።",
  "— ኦሪት ዘዳግም 32:12",
  "",
  "15ኛ ዓመት Anniversary",
  "",
  "እግዚአብሔር ብቻዉን መራዉ",
  "ከታህሳስ 23-25",
  "",
  BOT_USERNAME,
].join("\n");

const SINGLE_FRAME_SOURCE = "/template.png";
const GROUP_FRAME_SOURCE = "/group_template.png";

// A portrait photo is treated as an individual photo. A landscape or square
// photo is treated as a group photo. The frame is applied without any button.
function pickPhotoCategory(
  width: number,
  height: number,
): "SINGLE" | "GROUP" {
  return height > width ? "SINGLE" : "GROUP";
}

function buildFrameLayers(category: "SINGLE" | "GROUP"): CompositionLayer[] {
  const isSingle = category === "SINGLE";
  return [
    {
      id: "official-frame",
      type: "IMAGE_ASSET",
      name: isSingle ? "Individual Frame" : "Group Frame",
      source: isSingle ? SINGLE_FRAME_SOURCE : GROUP_FRAME_SOURCE,
      x: 50,
      y: 100,
      width: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: true,
      zIndex: 20,
      fit: "width",
      anchor: "bottom",
    },
  ];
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
        `${settings.telegramWelcomeMessage}\n\n📸 Send a photo right here in chat. Then tap Individual photo or Group photo. The bot adds the official frame and sends it back.`,
        Markup.inlineKeyboard([
          [Markup.button.callback("Help", "show_help")],
        ]),
      );
    } catch (error) {
      console.error("Telegram /start handler error:", error);
      await ctx.reply("Welcome to Frames. Please try again in a moment.");
    }
  });

  bot.command("help", async (ctx) => {
    if (ctx.chat) {
      await sendHelpVideo(String(ctx.chat.id)).catch((error) => {
        console.error("Telegram help video error:", error);
      });
    }
    await ctx.reply(HELP_TEXT);
  });

  bot.command("about", async (ctx) => {
    const settings = await getAppSettings();
    await ctx.reply(
      [
        `${settings.appName} — ${settings.appTaglineAmharic}`,
        "",
        `Bot: ${BOT_USERNAME}`,
        "Developer: Joseph Tadesse",
        "Telegram: @josepht273",
        "",
        "Roles:",
        "• Media Team Member",
        "• Evangelism Team Member",
        "• 4th year Software student",
        "",
        "Your original photograph is preserved faithfully at full resolution without AI alteration or cropping.",
      ].join("\n"),
      Markup.inlineKeyboard([
        [Markup.button.url("Open the bot", "https://t.me/wkuevasue_bot")],
        [Markup.button.url("Contact on Telegram", "https://t.me/josepht273")],
      ]),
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
      category: pickPhotoCategory(width, height),
      originalImageKey: storageKey,
      originalWidth: width,
      originalHeight: height,
      outputFormat: "png",
      layers: [],
      status: "PENDING",
    });

    await params.reply(
      "Which frame do you want for this photo?",
      Markup.inlineKeyboard([
        [
          Markup.button.callback(
            "👤 Individual photo",
            `frame:SINGLE:${job.id}`,
          ),
        ],
        [Markup.button.callback("👥 Group photo", `frame:GROUP:${job.id}`)],
      ]),
    );
  }

  async function renderJobPhoto(params: {
    jobId: number;
    category: "SINGLE" | "GROUP";
    dbUserId: number;
    telegramUserId: string;
    reply: (text: string) => Promise<unknown>;
  }) {
    const job = await getGenerationJobById(params.jobId);
    if (!job) {
      await params.reply("This photo is no longer available. Please send it again.");
      return;
    }

    const frameLayers = buildFrameLayers(params.category);
    await params.reply("⏳ Applying the official frame...");

    try {
      const buffer = await readObject(job.originalImageKey);
      const templates = await listTemplates({ category: params.category });
      const template = templates.find((t) => t.isDefault) || templates[0];
      if (!template) {
        throw new Error("No active frame template is available.");
      }

      const claimed = await claimPendingGenerationJob(
        job.id,
        template.id,
        params.category,
        frameLayers,
      );
      if (!claimed) {
        await params.reply("This photo is already being processed.");
        return;
      }

      const composed = await composePhoto({
        originalPhotoBuffer: buffer,
        layers: frameLayers,
        outputFormat: "png",
        resolveAssetBuffer: async (layer: CompositionLayer) => {
          if (!layer.assetId) return null;
          const asset = await getAssetById(layer.assetId);
          if (!asset || !asset.isActive) return null;
          if (!asset.isPublic && asset.ownerUserId !== params.dbUserId) {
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

      const baseUrl = getPublicBaseUrl();
      const shareButtons: Array<Array<ReturnType<typeof Markup.button.switchToChat> | ReturnType<typeof Markup.button.webApp>>> = [
        [
          Markup.button.switchToChat(
            "📤 Share to a group",
            buildSharePayload(job.id),
          ),
        ],
      ];
      if (baseUrl) {
        shareButtons.push([
          Markup.button.webApp(
            "📖 Share to story",
            buildStoryShareUrl(job.id, createShareToken(job.id)),
          ),
        ]);
      }
      const shareKey = Markup.inlineKeyboard(shareButtons);

      const delivery = await sendGeneratedImageToTelegramUser({
        telegramUserId: params.telegramUserId,
        buffer: composed.buffer,
        filename: `frames-${job.id}.png`,
        caption: PHOTO_CAPTION,
        replyMarkup: shareKey,
      });

      if (!delivery.ok) {
        await params.reply(delivery.error);
      } else {
        await params.reply("✅ Frame applied and sent as a photo.");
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

  bot.on("inline_query", async (ctx) => {
    const query = ctx.inlineQuery.query.trim();
    const match = /^share:(\d+):([0-9a-f]+)$/.exec(query);
    if (!match) {
      await ctx.answerInlineQuery([], { cache_time: 0 });
      return;
    }
    const jobId = Number(match[1]);
    const token = match[2];
    if (!verifyShareToken(jobId, token) || !getPublicBaseUrl()) {
      await ctx.answerInlineQuery([], { cache_time: 0 });
      return;
    }
    const job = await getGenerationJobById(jobId);
    if (!job || job.status !== "COMPLETED" || !job.generatedImageKey) {
      await ctx.answerInlineQuery([], { cache_time: 0 });
      return;
    }
    const imageUrl = buildShareImageUrl(jobId, token);
    await ctx.answerInlineQuery(
      [
        {
          type: "photo",
          id: `share-${jobId}`,
          photo_url: imageUrl,
          thumbnail_url: imageUrl,
          photo_width: job.originalWidth,
          photo_height: job.originalHeight,
          title: "Framed photo",
          description: "Send this framed photo to the chat you choose",
          caption: PHOTO_CAPTION,
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: `Open ${BOT_USERNAME}`,
                  url: "https://t.me/wkuevasue_bot",
                },
              ],
            ],
          },
        },
      ],
      { cache_time: 0, is_personal: true },
    );
  });

  bot.action(/^frame:(SINGLE|GROUP):(\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    if (!ctx.from) return;
    const category = ctx.match[1] === "SINGLE" ? "SINGLE" : "GROUP";
    const jobId = Number(ctx.match[2]);
    try {
      const dbUser = await getUserByTelegramId(String(ctx.from.id));
      const job = await getGenerationJobById(jobId);
      if (!dbUser || !job || (job.userId !== null && job.userId !== dbUser.id)) {
        await ctx.reply("This photo is no longer available. Please send it again.");
        return;
      }
      if (job.status !== "PENDING") {
        await ctx.reply("This photo is already being processed.");
        return;
      }
      await renderJobPhoto({
        jobId,
        category,
        dbUserId: dbUser.id,
        telegramUserId: String(ctx.from.id),
        reply: (text) => ctx.reply(text),
      });
    } catch (error) {
      console.error("Telegram frame choice error:", error);
      await ctx.reply("Could not apply the frame. Please send the photo again.");
    }
  });

  bot.action("show_help", async (ctx) => {
    await ctx.answerCbQuery();
    if (ctx.chat) {
      await sendHelpVideo(String(ctx.chat.id)).catch((error) => {
        console.error("Telegram help video error:", error);
      });
    }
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
 * Sends the short how-to video that shows users how to create the image.
 * Uses a public URL when one is configured, otherwise uploads the local file.
 */
async function sendHelpVideo(telegramUserId: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return;

  const baseUrl = getPublicBaseUrl();
  const caption =
    "▶️ How to create your framed photo:\n1. Send your photo here as a file.\n2. The bot adds the official frame.\n3. The bot sends the full-quality photo back.";

  const form = new FormData();
  form.append("chat_id", telegramUserId);
  form.append("caption", caption);
  form.append("supports_streaming", "true");

  if (baseUrl) {
    form.append("video", `${baseUrl}/help.mp4`);
  } else {
    const videoPath = path.resolve(process.cwd(), "public/help.mp4");
    const data = await fs.readFile(videoPath);
    form.append(
      "video",
      new Blob([new Uint8Array(data)], { type: "video/mp4" }),
      "help.mp4",
    );
  }

  const response = await fetch(
    `https://api.telegram.org/bot${token}/sendVideo`,
    { method: "POST", body: form, signal: AbortSignal.timeout(30_000) },
  );
  if (!response.ok) {
    throw new Error(`Telegram sendVideo ${response.status}: ${await response.text()}`);
  }
}

/**
 * Sends a generated photograph privately to the authenticated Telegram user
 * as a chat photo with a caption, so it is easy to share to chats and stories.
 */
export async function sendGeneratedImageToTelegramUser(params: {
  telegramUserId: string;
  buffer: Buffer;
  filename: string;
  caption: string;
  replyMarkup?: ReturnType<typeof Markup.inlineKeyboard>;
}): Promise<{ ok: true; method: "photo" } | { ok: false; error: string }> {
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

  // Telegram photo limits: 10 MB, and width + height at most 10000 pixels.
  const MAX_TELEGRAM_PHOTO_BYTES = 9 * 1024 * 1024;
  const MAX_PHOTO_SIDE_SUM = 10000;

  let uploadBuffer = params.buffer;
  let uploadName = params.filename;
  let mimeType = "image/png";

  try {
    const meta = await sharp(params.buffer).metadata();
    const sideSum = (meta.width ?? 0) + (meta.height ?? 0);
    if (params.buffer.length > MAX_TELEGRAM_PHOTO_BYTES || sideSum > MAX_PHOTO_SIDE_SUM) {
      uploadBuffer = await sharp(params.buffer)
        .rotate()
        .resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 92 })
        .toBuffer();
      uploadName = params.filename.replace(/\.png$/i, ".jpg");
      mimeType = "image/jpeg";
    }
  } catch (error) {
    console.error("Telegram photo preparation error:", error);
  }

  const sendPhoto = async (withMarkup: boolean): Promise<void> => {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("caption", params.caption);
    form.append(
      "photo",
      new Blob([new Uint8Array(uploadBuffer)], { type: mimeType }),
      uploadName,
    );
    if (withMarkup && params.replyMarkup) {
      // Markup.inlineKeyboard() returns { reply_markup: { inline_keyboard } },
      // so send only the inner object to Telegram.
      const markup = params.replyMarkup.reply_markup ?? params.replyMarkup;
      form.append("reply_markup", JSON.stringify(markup));
    }

    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendPhoto`,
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
  };

  try {
    try {
      await sendPhoto(true);
    } catch (error) {
      if (!params.replyMarkup) throw error;
      console.error(
        "Telegram sendPhoto with buttons failed, retrying without buttons:",
        error instanceof Error ? error.message : error,
      );
      await sendPhoto(false);
    }
    return { ok: true, method: "photo" };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error("Telegram delivery error:", detail, error);
    return {
      ok: false,
      error: `Could not deliver the file via Telegram (${detail}). Make sure you have started a chat with the bot; your generated image remains available to download.`,
    };
  }
}
