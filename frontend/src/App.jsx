import React, { useState, useEffect } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Link,
  useParams,
  useNavigate,
} from "react-router-dom";
import axios from "axios";
import { FaTwitter, FaFacebook, FaLinkedin } from "react-icons/fa";

const API = "http://localhost:5000";

/* --------------------------------------------
   ICONS
-------------------------------------------- */
const Chevron = ({ open }) => (
  <svg
    className={`w-5 h-5 transition-transform ${
      open ? "rotate-180" : "rotate-0"
    }`}
    viewBox="0 0 24 24"
    fill="none"
  >
    <path
      d="M6 9l6 6 6-6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const Plus = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
    <path
      d="M12 5v14M5 12h14"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

/* --------------------------------------------
   ACCORDION SECTION
-------------------------------------------- */
function Section({ title, subtitle, open, onToggle, children }) {
  return (
    <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-4 hover:bg-gray-50"
      >
        <div>
          <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </div>
        <Chevron open={open} />
      </button>
      <div
        className={`px-4 transition-all duration-300 overflow-hidden ${
          open ? "max-h-[1200px] pb-6" : "max-h-0"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

/* --------------------------------------------
   IMPORT RSS
-------------------------------------------- */
function ImportRSS({ onImported }) {
  const [rssUrl, setUrl] = useState("");
  const [loading, setLoading] = useState(false);

  const importFeed = async () => {
    if (!rssUrl) return alert("Enter RSS URL");
    try {
      setLoading(true);
      const res = await axios.post(`${API}/api/import`, { rssUrl });
      onImported(res.data.podcastId);
    } catch (err) {
      console.error(err);
      alert("Import failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-3">
      <div className="flex gap-2">
        <input
          value={rssUrl}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/feed.xml"
          className="flex-1 border rounded px-3 py-2"
        />
        <button
          onClick={importFeed}
          disabled={loading}
          className="bg-blue-600 text-white px-4 py-2 rounded flex items-center gap-2"
        >
          <Plus /> {loading ? "Importing..." : "Import"}
        </button>
      </div>
      <p className="text-sm text-gray-500">
        Tip: First 100 episodes imported instantly.
      </p>
    </div>
  );
}

/* --------------------------------------------
   BRANDING
-------------------------------------------- */
function Branding({ podcastId, refresh, onSaved }) {
  const [data, setData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    customTitle: "",
    customDescription: "",
    customImage: "",
    previewImage: "",
    themeColor: "#0ea5e9",
  });
  const [showShare, setShowShare] = useState(false);

  useEffect(() => {
    if (!podcastId) return;
    (async () => {
      try {
        const res = await axios.get(
          `${API}/api/podcasts/${podcastId}?page=1&limit=6`
        );
        const p = res.data.podcast;
        setData(p);
        setForm({
          customTitle: p.customTitle || p.title,
          customDescription: p.customDescription || p.description,
          customImage: p.customImage || p.image,
          previewImage: p.customImage || p.image,
          themeColor: p.themeColor || "#0ea5e9",
        });
      } catch (err) {
        console.error(err);
      }
    })();
  }, [podcastId, refresh]);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_SIZE = 600;
        let width = img.width;
        let height = img.height;
        if (width > height && width > MAX_SIZE) {
          height *= MAX_SIZE / width;
          width = MAX_SIZE;
        }
        if (height > width && height > MAX_SIZE) {
          width *= MAX_SIZE / height;
          height = MAX_SIZE;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        setForm({
          ...form,
          customImage: canvas.toDataURL("image/jpeg", 0.7),
          previewImage: canvas.toDataURL("image/jpeg", 0.7),
        });
      };
    };
    reader.readAsDataURL(file);
  };

  const saveBranding = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/api/podcast/${podcastId}/branding`, form);
      onSaved();
    } catch (err) {
      console.error(err);
      alert("Save failed");
    } finally {
      setSaving(false);
    }
  };

  const publishPodcast = async () => {
    try {
      await axios.put(`${API}/api/podcast/${podcastId}/publish`);
      onSaved(true); // refresh preview
      setShowShare(true); // show modal
    } catch (err) {
      console.error(err);
      alert("Publish failed");
    }
  };

  if (!podcastId)
    return <p className="p-4 text-gray-500">Import a feed first.</p>;
  if (!data) return <p className="p-4">Loading…</p>;

  return (
    <div className="grid gap-4">
      <div className="grid md:grid-cols-2 gap-3">
        <input
          value={form.customTitle}
          onChange={(e) => setForm({ ...form, customTitle: e.target.value })}
          className="border rounded px-3 py-2"
          placeholder="Custom Title"
        />
        <input
          type="color"
          value={form.themeColor}
          onChange={(e) => setForm({ ...form, themeColor: e.target.value })}
          className="h-10 w-20 rounded"
        />
      </div>
      <textarea
        value={form.customDescription}
        onChange={(e) =>
          setForm({ ...form, customDescription: e.target.value })
        }
        rows={3}
        className="border rounded px-3 py-2"
        placeholder="Custom Description"
      />
      <div className="grid gap-2">
        <label className="text-sm text-gray-600">Upload Podcast Image</label>
        <input type="file" accept="image/*" onChange={handleImageUpload} />
        {form.previewImage && (
          <img
            src={form.previewImage}
            className="w-28 h-28 mt-2 rounded object-cover border"
            alt="Preview"
          />
        )}
      </div>
      <div className="flex gap-3">
        <button
          onClick={saveBranding}
          className="bg-green-600 text-white px-4 py-2 rounded"
        >
          {saving ? "Saving..." : "Save"}
        </button>
        <button
          onClick={publishPodcast}
          className="bg-blue-600 text-white px-4 py-2 rounded"
        >
          Publish
        </button>
      </div>

      {showShare && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg max-w-sm w-full space-y-4">
            <h3 className="text-lg font-bold">Share Your Podcast</h3>
            <p className="text-sm text-gray-600">
              Publishing is complete! Share your podcast on social media.
            </p>
            <div className="flex gap-3 justify-center">
              <a
                href={`https://twitter.com/intent/tweet?url=https://yourdomain.com/podcast/${podcastId}/share`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 px-3 py-2 bg-blue-400 text-white rounded hover:bg-blue-500"
              >
                <FaTwitter /> Twitter
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=https://yourdomain.com/podcast/${podcastId}/share`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 px-3 py-2 bg-blue-700 text-white rounded hover:bg-blue-800"
              >
                <FaFacebook /> Facebook
              </a>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=https://yourdomain.com/podcast/${podcastId}/share`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 px-3 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                <FaLinkedin /> LinkedIn
              </a>
            </div>
            <button
              onClick={() => setShowShare(false)}
              className="mt-3 w-full bg-gray-200 text-gray-800 px-4 py-2 rounded hover:bg-gray-300"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------
   PREVIEW
-------------------------------------------- */
function Preview({ podcastId, refresh }) {
  const [podcast, setPodcast] = useState(null);
  useEffect(() => {
    if (!podcastId) return;
    (async () => {
      try {
        const res = await axios.get(
          `${API}/api/podcasts/${podcastId}?page=1&limit=6`
        );
        setPodcast(res.data.podcast);
      } catch (err) {
        console.error(err);
      }
    })();
  }, [podcastId, refresh]);

  if (!podcast) return <p className="p-4">Loading…</p>;

  return (
    <div className="p-4 border rounded bg-white">
      <h3 className="text-lg font-semibold mb-2">Preview</h3>
      <div className="flex gap-4">
        <img
          src={podcast.customImage || podcast.image}
          alt="Podcast"
          className="w-28 h-28 object-cover rounded"
        />
        <div>
          <h4 className="font-semibold">
            {podcast.customTitle || podcast.title}
          </h4>
          <p className="text-gray-500 text-sm">{podcast.customDescription}</p>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------
   LISTENERS
-------------------------------------------- */
function Listeners() {
  const [podcasts, setPodcasts] = useState([]);
  const navigate = useNavigate();
  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get(`${API}/api/public/podcasts`);
        setPodcasts(res.data);
      } catch (err) {
        console.error(err);
      }
    })();
  }, []);
  return (
    <div className="p-4 md:p-6 bg-gray-50 min-h-screen">
      <h1 className="text-2xl font-bold mb-4">Published Podcasts</h1>
      <div className="grid md:grid-cols-3 gap-4">
        {podcasts.map((p) => (
          <div
            key={p._id}
            className="bg-white rounded-xl shadow p-4 cursor-pointer"
            onClick={() => navigate(`/podcast/${p._id}`)}
          >
            <img
              src={p.customImage || p.image}
              className="w-full h-40 object-cover rounded mb-2"
              alt={p.customTitle || p.title}
            />
            <h3 className="font-semibold text-lg truncate">
              {p.customTitle || p.title}
            </h3>
            <p className="text-sm text-gray-500 truncate">
              {p.customDescription}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------------------
   PODCAST DETAIL
-------------------------------------------- */
function PodcastDetail() {
  const { id } = useParams();
  const [podcast, setPodcast] = useState(null);
  const navigate = useNavigate();
  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get(`${API}/api/public/podcasts/${id}`);
        setPodcast(res.data);
      } catch (err) {
        console.error(err);
      }
    })();
  }, [id]);
  if (!podcast) return <p className="p-4">Loading…</p>;
  return (
    <div className="p-4 md:p-6 bg-gray-50 min-h-screen">
      <button
        className="text-blue-600 mb-4"
        onClick={() => navigate("/listeners")}
      >
        ← Back
      </button>
      <div className="flex gap-4 mb-4">
        <img
          src={podcast.customImage || podcast.image}
          className="w-40 h-40 object-cover rounded"
        />
        <div>
          <h2 className="text-2xl font-bold">
            {podcast.customTitle || podcast.title}
          </h2>
          <p className="text-gray-500">{podcast.customDescription}</p>
        </div>
      </div>
      <h3 className="text-xl font-semibold mb-2">Episodes</h3>
      <div className="space-y-3">
        {podcast.episodes?.map((ep) => (
          <div
            key={ep._id}
            className="bg-white rounded-xl shadow p-3 cursor-pointer"
            onClick={() => navigate(`/episode/${ep._id}`)}
          >
            <h4 className="font-medium truncate">{ep.title}</h4>
            <p className="text-xs text-gray-400">
              {new Date(ep.pubDate).toLocaleString()}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------------------
   EPISODE PLAYER
-------------------------------------------- */
function EpisodePlayer() {
  const { id } = useParams();
  const [episode, setEpisode] = useState(null);
  const [podcast, setPodcast] = useState(null);
  const navigate = useNavigate();
  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get(`${API}/api/public/podcasts`);
        let found = null;
        for (let p of res.data) {
          const ep = (p.episodes || []).find((e) => e._id === id);
          if (ep) {
            found = { episode: ep, podcast: p };
            break;
          }
        }
        if (found) {
          setEpisode(found.episode);
          setPodcast(found.podcast);
        } else {
          setEpisode(null);
        }
      } catch (err) {
        console.error(err);
        setEpisode(null);
      }
    })();
  }, [id]);
  if (!episode || !podcast) return <p className="p-4">Loading…</p>;
  return (
    <div className="p-4 md:p-6 bg-gray-50 min-h-screen flex flex-col items-center">
      <button
        className="text-blue-600 mb-4 self-start"
        onClick={() => navigate(-1)}
      >
        ← Back
      </button>
      <div className="flex flex-col items-center mb-4">
        <img
          src={podcast.customImage || podcast.image}
          alt={podcast.customTitle || podcast.title}
          className="w-40 h-40 rounded object-cover mb-2"
        />
        <h2 className="text-2xl font-bold">
          {podcast.customTitle || podcast.title}
        </h2>
        <p className="text-gray-500 text-sm text-center max-w-md">
          {podcast.customDescription}
        </p>
      </div>
      <div className="flex flex-col items-center">
        <h3 className="text-xl font-semibold mb-2">{episode.title}</h3>
        <audio
          controls
          src={episode.audioUrl}
          className="w-full max-w-2xl mb-2"
          autoPlay
        />
        <p className="text-gray-500 mb-2">
          {new Date(episode.pubDate).toLocaleString()}
        </p>
        <p className="max-w-2xl text-center">{episode.description}</p>
      </div>
    </div>
  );
}

/* --------------------------------------------
   ROOT APP
-------------------------------------------- */
export default function App() {
  const [open, setOpen] = useState("import");
  const [podcastId, setPodcastId] = useState(null);
  const [refresh, setRefresh] = useState(false);

  const toggle = (name) => setOpen(open === name ? "" : name);
  const reload = () => setRefresh((x) => !x);

  return (
    <Router>
      <Routes>
        <Route
          path="/"
          element={
            <div className="p-4 md:p-6 bg-gray-50 min-h-screen">
              <div className="max-w-md md:max-w-4xl mx-auto space-y-4">
                <header className="space-y-1">
                  <h1 className="text-2xl font-bold">Podcast Builder</h1>
                  <p className="text-gray-500">
                    Import, brand, preview, and publish your podcasts.
                  </p>
                  <Link
                    to="/listeners"
                    className="text-blue-600 mt-2 display-block"
                  >
                    {" "}
                    Go to Listeners Page{" "}
                  </Link>
                </header>

                <Section
                  title="1. Import RSS Feed"
                  open={open === "import"}
                  onToggle={() => toggle("import")}
                >
                  <ImportRSS
                    onImported={(id) => {
                      setPodcastId(id);
                      setOpen("branding");
                    }}
                  />
                </Section>

                <Section
                  title="2. Branding"
                  open={open === "branding"}
                  onToggle={() => toggle("branding")}
                >
                  <Branding
                    podcastId={podcastId}
                    refresh={refresh}
                    onSaved={reload}
                  />
                </Section>

                <Section
                  title="3. Preview"
                  open={open === "preview"}
                  onToggle={() => toggle("preview")}
                >
                  <Preview podcastId={podcastId} refresh={refresh} />
                </Section>
              </div>
            </div>
          }
        />
        <Route path="/listeners" element={<Listeners />} />
        <Route path="/podcast/:id" element={<PodcastDetail />} />
        <Route path="/episode/:id" element={<EpisodePlayer />} />
      </Routes>
    </Router>
  );
}
