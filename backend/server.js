// server/server.js
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import Parser from "rss-parser";
import dotenv from "dotenv";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import streamifier from "streamifier";
import path from "path";
import { fileURLToPath } from "url";
import axios from "axios";

dotenv.config();
const app = express();

app.use(cors({ origin: "*", methods: "GET,POST,PUT,DELETE" }));
app.use(express.json());

const parser = new Parser();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Cloudinary
if (process.env.CLOUDINARY_URL) cloudinary.config({ secure: true });

// DB
const MONGO = process.env.MONGODB_URI || "mongodb://localhost:27017/rssdemo";
mongoose.connect(MONGO).then(() => console.log("MongoDB connected"));

// Schemas
const PodcastSchema = new mongoose.Schema({
  title: String,
  description: String,
  image: String,
  rssUrl: { type: String, unique: true, index: true },

  customTitle: String,
  customDescription: String,
  customImage: String,
  themeColor: String,

  isPublished: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

const EpisodeSchema = new mongoose.Schema({
  podcastId: { type: mongoose.Schema.Types.ObjectId, index: true },
  guid: { type: String, index: true },
  title: String,
  audioUrl: String,
  pubDate: Date,
  description: String,
  image: String,
  duration: String,
});

EpisodeSchema.index({ podcastId: 1, pubDate: -1 });

const Podcast = mongoose.model("Podcast", PodcastSchema);
const Episode = mongoose.model("Episode", EpisodeSchema);

const upload = multer();

// Helper
function toEpisodeDoc(item, podcastId) {
  return {
    podcastId,
    guid: item.guid || item.id || item.link || item.enclosure?.url,
    title: item.title || "Untitled",
    audioUrl: item.enclosure?.url || "",
    pubDate: item.pubDate ? new Date(item.pubDate) : new Date(),
    description: item.contentSnippet || item.content || "",
    image: item.itunes?.image || "",
    duration: item.itunes?.duration || "",
  };
}

/* ----------------------------
   RSS IMPORT
---------------------------- */
app.post("/api/import", async (req, res) => {
  try {
    const { rssUrl } = req.body;
    if (!rssUrl)
      return res
        .status(400)
        .json({ success: false, message: "rssUrl required" });

    const feed = await parser.parseURL(rssUrl);
    const podcast = await Podcast.findOneAndUpdate(
      { rssUrl },
      {
        title: feed.title || "Untitled",
        description: feed.description || "",
        image: feed.itunes?.image || feed.image?.url || "",
        rssUrl,
        isPublished: false,
      },
      { upsert: true, new: true }
    );

    const items = feed.items || [];
    const FIRST_N = 100;
    const firstBatch = items
      .slice(0, FIRST_N)
      .map((it) => toEpisodeDoc(it, podcast._id));
    if (firstBatch.length)
      await Episode.insertMany(firstBatch, { ordered: false }).catch(() => {});

    // Background import
    const remaining = items.slice(FIRST_N);
    if (remaining.length > 0) {
      (async () => {
        const CHUNK = 200;
        for (let i = 0; i < remaining.length; i += CHUNK) {
          const slice = remaining
            .slice(i, i + CHUNK)
            .map((it) => toEpisodeDoc(it, podcast._id));
          await Episode.insertMany(slice, { ordered: false }).catch(() => {});
          await new Promise((r) => setTimeout(r, 200));
        }
      })();
    }

    res.json({
      success: true,
      podcastId: podcast._id,
      message: `Imported ${Math.min(
        FIRST_N,
        items.length
      )} episodes. Remaining ${Math.max(
        0,
        items.length - FIRST_N
      )} syncing in background.`,
    });
  } catch (err) {
    console.error(err);
    res.status(400).json({ success: false, message: "Failed to import RSS" });
  }
});

/* ----------------------------
   PODCAST DETAIL & EPISODES
---------------------------- */
app.get("/api/podcasts/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);
    const skip = (page - 1) * limit;

    const podcast = await Podcast.findById(id);
    if (!podcast) return res.status(404).json({ message: "Podcast not found" });

    const total = await Episode.countDocuments({ podcastId: id });
    const episodes = await Episode.find({ podcastId: id })
      .sort({ pubDate: -1 })
      .skip(skip)
      .limit(limit);

    res.json({
      podcast,
      episodes,
      total,
      limit,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

/* ----------------------------
   BRANDING
---------------------------- */
app.put("/api/podcast/:id/branding", async (req, res) => {
  try {
    const updated = await Podcast.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
    });
    res.json({ success: true, podcast: updated });
  } catch {
    res.status(500).json({ success: false, message: "Update failed" });
  }
});

/* ----------------------------
   PUBLISH
---------------------------- */
app.put("/api/podcast/:id/publish", async (req, res) => {
  try {
    const updated = await Podcast.findByIdAndUpdate(
      req.params.id,
      { isPublished: true },
      { new: true }
    );
    res.json({ success: true, message: "Podcast published", podcast: updated });
  } catch {
    res.status(500).json({ success: false, message: "Publish failed" });
  }
});

/* ----------------------------
   PUBLIC LIST
---------------------------- */
app.get("/api/public/podcasts", async (req, res) => {
  try {
    const podcasts = await Podcast.find({ isPublished: true })
      .sort({ createdAt: -1 })
      .limit(50);
    const list = await Promise.all(
      podcasts.map(async (p) => {
        const episodes = await Episode.find({ podcastId: p._id }).sort({
          pubDate: -1,
        });
        return { ...p.toObject(), episodes };
      })
    );
    res.json(list);
  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

/* ----------------------------
   PUBLIC DETAIL
---------------------------- */
app.get("/api/public/podcasts/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const podcast = await Podcast.findOne({ _id: id, isPublished: true });
    if (!podcast) return res.status(404).json({ message: "Not found" });

    const episodes = await Episode.find({ podcastId: id }).sort({
      pubDate: -1,
    });
    res.json({ podcast, episodes });
  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

/* ----------------------------
   IMAGE UPLOAD
---------------------------- */
app.post("/api/upload-image", upload.single("image"), async (req, res) => {
  try {
    if (!process.env.CLOUDINARY_URL)
      return res.status(400).json({ message: "Cloudinary not configured" });

    const buffer = req.file.buffer;
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: "podcast_branding" }, (err, result) => {
          if (err) reject(err);
          else resolve(result);
        })
        .end(buffer);
    });

    res.json({ url: result.secure_url });
  } catch {
    res.status(500).json({ message: "Upload failed" });
  }
});

/* ----------------------------
   SOCIAL SHARING (OG META PAGES)
---------------------------- */
app.get("/podcast/:id/share", async (req, res) => {
  try {
    const { id } = req.params;
    const podcast = await Podcast.findOne({ _id: id, isPublished: true });
    if (!podcast) return res.status(404).send("Podcast not found");

    const title = podcast.customTitle || podcast.title;
    const description = podcast.customDescription || podcast.description;
    const image = podcast.customImage || podcast.image;
    const url = `https://yourdomain.com/podcast/${id}`; // replace with your domain

    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${title}</title>

        <!-- Open Graph -->
        <meta property="og:title" content="${title}" />
        <meta property="og:description" content="${description}" />
        <meta property="og:image" content="${image}" />
        <meta property="og:url" content="${url}" />
        <meta property="og:type" content="website" />

        <!-- Twitter Card -->
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="${title}" />
        <meta name="twitter:description" content="${description}" />
        <meta name="twitter:image" content="${image}" />
      </head>
      <body>
        <p>Redirecting to podcast...</p>
        <script>
          window.location.href = "/podcast/${id}";
        </script>
      </body>
      </html>
    `;
    res.send(html);
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

/* ----------------------------
   SERVE REACT APP
---------------------------- */
// Serve React build
app.use(express.static(path.join(__dirname, "build")));

app.get("/*", (req, res) => {
  res.sendFile(path.join(__dirname, "build", "index.html"));
});

/* ----------------------------
   START SERVER
---------------------------- */
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
