import React, { useEffect, useMemo, useState } from "react";
import {
  Bookmark,
  ExternalLink,
  Film,
  Globe,
  Hash,
  Instagram,
  Linkedin,
  Loader2,
  Newspaper,
  Pin,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
  Youtube,
} from "lucide-react";
import {
  createBlogPost,
  deleteBlogPost,
  fetchBlogPosts,
  updateBlogPost,
} from "../services/api";
import { showPlatformAlert, showPlatformConfirm } from "../components/PlatformDialog";

const PLATFORM_TABS = [
  { id: "all", label: "All Posts", icon: Newspaper },
  { id: "youtube", label: "YouTube", icon: Youtube },
  { id: "instagram", label: "Instagram", icon: Instagram },
  { id: "linkedin", label: "LinkedIn", icon: Linkedin },
  { id: "x", label: "X / Twitter", icon: Share2 },
  { id: "article", label: "Articles & Web", icon: Globe },
];

function extractUrlFromInput(raw = "") {
  const s = String(raw || "").trim();
  if (!s) return "";
  // Support pasted <iframe src="..."> or <blockquote ... href="..."> embed snippets cleanly
  const srcMatch = s.match(/src=["'](https?:\/\/[^"']+)["']/i);
  if (srcMatch?.[1]) return srcMatch[1];
  const hrefMatch = s.match(/data-instgrm-permalink=["'](https?:\/\/[^"']+)["']/i) || s.match(/href=["'](https?:\/\/[^"']+)["']/i);
  if (hrefMatch?.[1]) return hrefMatch[1];
  return s;
}

export function detectEmbedPreview(rawInput = "", hint = "") {
  const url = extractUrlFromInput(rawInput);
  const lower = url.toLowerCase();
  const h = String(hint || "").toLowerCase();

  if (lower.includes("youtube.com") || lower.includes("youtu.be") || lower.includes("youtube-nocookie.com") || h === "youtube") {
    const m = url.match(
      /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{6,20})/
    );
    return {
      platform: "youtube",
      url,
      embedUrl: m?.[1] ? `https://www.youtube-nocookie.com/embed/${m[1]}` : url,
      canIframe: Boolean(m?.[1] || lower.includes("/embed/")),
    };
  }

  if (lower.includes("instagram.com") || lower.includes("instagr.am") || h === "instagram") {
    const m = url.match(/instagram\.com\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
    const kind = lower.includes("/reel") ? "reel" : "p";
    return {
      platform: "instagram",
      isReel: kind === "reel",
      url,
      embedUrl: m?.[1] ? `https://www.instagram.com/${kind}/${m[1]}/embed/` : url,
      canIframe: Boolean(m?.[1] || lower.includes("/embed")),
    };
  }

  if (lower.includes("linkedin.com") || h === "linkedin") {
    if (lower.includes("/embed/feed/update/")) {
      return { platform: "linkedin", url, embedUrl: url.split("?")[0], canIframe: true };
    }
    const urn = url.match(/(urn:li:(?:activity|share|ugcPost):\d+)/);
    const act = url.match(/activity-(\d+)/);
    const resolved = urn?.[1]
      ? `https://www.linkedin.com/embed/feed/update/${urn[1]}`
      : act?.[1]
      ? `https://www.linkedin.com/embed/feed/update/urn:li:activity:${act[1]}`
      : url;
    return {
      platform: "linkedin",
      url,
      embedUrl: resolved,
      canIframe: resolved.includes("/embed/feed/update/"),
    };
  }

  if (lower.includes("twitter.com") || lower.includes("x.com/") || h === "x") {
    const tm = url.match(/\/status\/(\d+)/);
    return {
      platform: "x",
      url,
      embedUrl: tm?.[1] ? `https://platform.twitter.com/embed/Tweet.html?id=${tm[1]}` : url,
      canIframe: Boolean(tm?.[1]),
    };
  }

  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vm?.[1]) {
    return {
      platform: "article",
      url,
      embedUrl: `https://player.vimeo.com/video/${vm[1]}`,
      canIframe: true,
    };
  }

  return {
    platform: h && ["youtube", "instagram", "linkedin", "x", "article"].includes(h) ? h : "article",
    url,
    embedUrl: url,
    canIframe: false,
  };
}

function PlatformBadge({ platform }) {
  const styles = {
    youtube: { label: "YouTube", cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800", Icon: Youtube },
    instagram: { label: "Instagram", cls: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/50 dark:text-fuchsia-300 dark:border-fuchsia-800", Icon: Instagram },
    linkedin: { label: "LinkedIn", cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800", Icon: Linkedin },
    x: { label: "X / Twitter", cls: "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700", Icon: Share2 },
    article: { label: "Web / Blog", cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800", Icon: Globe },
  };
  const meta = styles[platform] || styles.article;
  const Icon = meta.Icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${meta.cls}`}>
      <Icon className="w-3 h-3" /> {meta.label}
    </span>
  );
}

function EmbedStage({ post, compact = false }) {
  const [iframeExpanded, setIframeExpanded] = useState(false);
  const [dynamicHeight, setDynamicHeight] = useState(null);
  const preview = useMemo(
    () => detectEmbedPreview(post.normalized_embed_url || post.embed_url, post.platform),
    [post.normalized_embed_url, post.embed_url, post.platform]
  );

  // Cleanly auto-resize embedded social posts (Instagram, X/Twitter, LinkedIn) via postMessage so nothing clips or scrolls internally
  useEffect(() => {
    setDynamicHeight(null);
    const onMsg = (ev) => {
      try {
        const origin = String(ev.origin || "");
        if (!origin.includes("instagram.com") && !origin.includes("twitter.com") && !origin.includes("linkedin.com")) {
          return;
        }
        const raw = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
        if (!raw || typeof raw !== "object") return;
        const h =
          Number(raw?.details?.height) ||
          Number(raw?.height) ||
          Number(raw?.["twttr.embed"]?.params?.[0]?.height) ||
          0;
        if (h >= 240 && h <= 1400) {
          setDynamicHeight(Math.ceil(h) + 8);
        }
      } catch {
        // ignore unrelated postMessage payloads
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [post.id, post.embed_url]);

  const rawEmbedSrc = post.normalized_embed_url || preview.embedUrl;
  const embedSrc =
    post.platform === "instagram"
      ? rawEmbedSrc.replace(/\/embed\/captioned\/?$/i, "/embed/")
      : rawEmbedSrc;

  if (post.platform === "youtube" && preview.canIframe) {
    return (
      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-black aspect-video w-full">
        <iframe
          src={embedSrc}
          title={post.title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
        />
      </div>
    );
  }

  if (post.platform === "instagram" && preview.canIframe) {
    // Fit the full Instagram post / Reel vertically inside its card frame without inner scrolling
    const defaultH = compact ? 520 : preview.isReel ? 680 : 620;
    const targetH = dynamicHeight || defaultH;
    return (
      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 flex justify-center">
        <iframe
          src={embedSrc}
          title={post.title}
          style={{ height: `${targetH}px` }}
          className="w-full max-w-[440px] border-0 overflow-hidden"
          frameBorder="0"
          scrolling="no"
          loading="lazy"
        />
      </div>
    );
  }

  if (post.platform === "linkedin" && preview.canIframe) {
    const targetH = dynamicHeight || (compact ? 420 : 560);
    return (
      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <iframe
          src={embedSrc}
          title={post.title}
          style={{ height: `${targetH}px` }}
          className="w-full border-0 overflow-hidden"
          frameBorder="0"
          scrolling="no"
          allowFullScreen
          loading="lazy"
        />
      </div>
    );
  }

  if (post.platform === "x" && preview.canIframe) {
    const targetH = dynamicHeight || (compact ? 380 : 520);
    return (
      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <iframe
          src={embedSrc}
          title={post.title}
          style={{ height: `${targetH}px` }}
          className="w-full border-0 overflow-hidden"
          frameBorder="0"
          scrolling="no"
          loading="lazy"
        />
      </div>
    );
  }

  // Generic Blog / Article / Non-embeddable social link card with optional inline reader toggle
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/70 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 text-brand-600" /> Embedded External Link
          </div>
          <a
            href={post.embed_url}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-bold text-brand-700 dark:text-indigo-300 hover:underline break-all mt-1 block"
          >
            {post.embed_url}
          </a>
        </div>
        <a
          href={post.embed_url}
          target="_blank"
          rel="noreferrer"
          className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Open
        </a>
      </div>

      {iframeExpanded ? (
        <div className="space-y-2">
          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white">
            <iframe
              src={embedSrc}
              title={post.title}
              className="w-full h-[360px]"
              sandbox="allow-scripts allow-same-origin allow-popups"
              loading="lazy"
            />
          </div>
          <button
            type="button"
            onClick={() => setIframeExpanded(false)}
            className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
          >
            Hide Inline Frame
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIframeExpanded(true)}
          className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
        >
          <Film className="w-3.5 h-3.5" /> Try Inline Embed Preview
        </button>
      )}
    </div>
  );
}

export default function BlogsPage({ token, profile, effectiveRole }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activePlatform, setActivePlatform] = useState("all");
  const [search, setSearch] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  const [form, setForm] = useState({
    title: "",
    embed_url: "",
    platform: "",
    summary: "",
    tags: "",
    is_pinned: false,
  });

  const canModeratePin = ["admin", "executive", "hr", "manager"].includes(effectiveRole);

  const load = async (plat = activePlatform, q = search) => {
    setLoading(true);
    try {
      const list = await fetchBlogPosts(token, { platform: plat, q });
      setPosts(list);
    } catch (e) {
      setErr(e?.message || "Failed to load blog posts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(activePlatform, search);
  }, [token, activePlatform]);

  const livePreview = useMemo(
    () => detectEmbedPreview(form.embed_url, form.platform),
    [form.embed_url, form.platform]
  );

  const handleCreate = async (e) => {
    e.preventDefault();
    setErr("");
    const cleanUrl = extractUrlFromInput(form.embed_url);
    if (!cleanUrl || !cleanUrl.startsWith("http")) {
      setErr("Paste a valid YouTube, Instagram, LinkedIn, X, or Blog URL (or its embed code).");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createBlogPost(token, {
        title: form.title.trim(),
        embed_url: cleanUrl,
        platform: form.platform || livePreview.platform,
        summary: form.summary.trim(),
        tags: form.tags.trim(),
        is_pinned: form.is_pinned,
      });
      setPosts((prev) => [created, ...prev]);
      setForm({ title: "", embed_url: "", platform: "", summary: "", tags: "", is_pinned: false });
      setComposerOpen(false);
    } catch (e2) {
      setErr(e2?.message || "Could not publish post.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePin = async (post) => {
    try {
      const updated = await updateBlogPost(token, post.id, { is_pinned: !post.is_pinned });
      setPosts((prev) =>
        prev
          .map((p) => (p.id === post.id ? updated : p))
          .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
      );
    } catch (e) {
      showPlatformAlert(e.message || "Could not update pin state.", { title: "Update Error", tone: "error" });
    }
  };

  const handleDelete = async (postId) => {
    const ok = await showPlatformConfirm("Remove this embedded post from Blogs?", {
      title: "Delete Embedded Post",
      confirmLabel: "Remove Post",
      tone: "error",
    });
    if (!ok) return;
    try {
      await deleteBlogPost(token, postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (e) {
      showPlatformAlert(e.message || "Could not delete post.", { title: "Delete Error", tone: "error" });
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Header Banner */}
      <div className="glass-surface rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Newspaper className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              GramBasket Blogs &amp; Social Highlights
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Embed and share official YouTube videos, Instagram posts/reels, LinkedIn updates, X posts, and team articles in one feed.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              load(activePlatform, search);
            }}
            className="relative"
          >
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, tag, or author..."
              className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/70 outline-none focus:ring-2 focus:ring-brand-500 w-52"
            />
          </form>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Embed New Post
          </button>
        </div>
      </div>

      {/* Platform Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {PLATFORM_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activePlatform === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActivePlatform(tab.id)}
              className={`px-3.5 py-2 rounded-xl border font-bold inline-flex items-center gap-1.5 transition ${
                active
                  ? "bg-brand-600 border-brand-600 text-white shadow-sm"
                  : "glass-option text-slate-700 dark:text-slate-200 hover:border-brand-400"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      {err && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center justify-between gap-2">
          <span>{err}</span>
          <button type="button" onClick={() => setErr("")}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Feed Grid */}
      {loading ? (
        <div className="glass-surface rounded-2xl p-12 text-center text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
          Loading embedded posts...
        </div>
      ) : posts.length === 0 ? (
        <div className="glass-surface rounded-2xl p-12 text-center space-y-3">
          <Newspaper className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
            No blog posts or social embeds published yet
          </div>
          <p className="text-[11px] text-slate-500 max-w-md mx-auto">
            Click <strong>Embed New Post</strong> to add YouTube videos, Instagram reels/posts, LinkedIn updates, X threads, or engineering articles.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          {posts.map((post) => {
            const canDelete =
              post.author === profile?.id || ["admin", "executive", "hr"].includes(effectiveRole);
            const tagList = (post.tags || "")
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean);

            return (
              <article
                key={post.id}
                className="glass-surface rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {post.author_avatar_url ? (
                      <img
                        src={post.author_avatar_url}
                        alt={post.author_name}
                        className="w-10 h-10 rounded-xl avatar-hq border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-brand-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                        {(post.author_name || "GB").slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-extrabold text-slate-900 dark:text-white truncate">
                        {post.author_name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {post.author_code} • {post.author_position} •{" "}
                        {new Date(post.created_at).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {post.is_pinned && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                        <Pin className="w-3 h-3" /> Pinned
                      </span>
                    )}
                    <PlatformBadge platform={post.platform} />
                    {canModeratePin && (
                      <button
                        type="button"
                        onClick={() => handleTogglePin(post)}
                        className="p-1.5 rounded-lg glass-option text-slate-600 hover:text-amber-600"
                        title={post.is_pinned ? "Unpin Post" : "Pin Post to Top"}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(post.id)}
                        className="p-1.5 rounded-lg glass-option text-slate-600 hover:text-rose-600"
                        title="Delete Post"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {post.title}
                  </h3>
                  {post.summary && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 whitespace-pre-wrap leading-relaxed">
                      {post.summary}
                    </p>
                  )}
                </div>

                <EmbedStage post={post} />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
                  <div className="flex flex-wrap gap-1.5">
                    {tagList.map((tg) => (
                      <span
                        key={tg}
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold inline-flex items-center gap-0.5"
                      >
                        <Hash className="w-2.5 h-2.5" /> {tg}
                      </span>
                    ))}
                  </div>
                  <a
                    href={post.embed_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-bold text-brand-600 dark:text-indigo-300 hover:underline inline-flex items-center gap-1"
                  >
                    View Source <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Embed Composer Modal */}
      {composerOpen && (
        <div
          onClick={() => setComposerOpen(false)}
          className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreate}
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center">
                  <Newspaper className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Publish Embedded Post / Blog
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Supports YouTube, Instagram, LinkedIn, X/Twitter, Vimeo, and Web Links.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Post URL or Embed Code
                </label>
                <input
                  required
                  value={form.embed_url}
                  onChange={(e) => setForm({ ...form, embed_url: e.target.value })}
                  placeholder="https://www.youtube.com/watch?v=... or Instagram / LinkedIn post URL"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent outline-none focus:ring-2 focus:ring-brand-500"
                />
                {form.embed_url && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="text-[10px] text-slate-500">Detected platform:</span>
                    <PlatformBadge platform={form.platform || livePreview.platform} />
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Title
                  </label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. GramBasket Product Launch Reel"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Platform (Optional Override)
                  </label>
                  <select
                    value={form.platform}
                    onChange={(e) => setForm({ ...form, platform: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                  >
                    <option value="">Auto-detect ({livePreview.platform})</option>
                    <option value="youtube">YouTube</option>
                    <option value="instagram">Instagram</option>
                    <option value="linkedin">LinkedIn</option>
                    <option value="x">X / Twitter</option>
                    <option value="article">Web Article / Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Caption / Summary (Optional)
                </label>
                <textarea
                  rows={2}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  placeholder="Add key takeaways, context, or announcement notes..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="Tags (comma-separated, e.g. engineering, launch)"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent outline-none"
                />
                {canModeratePin && (
                  <label className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_pinned}
                      onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })}
                    />
                    Pin to top
                  </label>
                )}
              </div>

              {livePreview.url.startsWith("http") && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Live Embed Preview</div>
                  <EmbedStage
                    compact
                    post={{
                      title: form.title || "Embed Preview",
                      platform: form.platform || livePreview.platform,
                      embed_url: livePreview.url,
                      normalized_embed_url: livePreview.embedUrl,
                    }}
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold disabled:opacity-60"
              >
                {submitting ? "Publishing..." : "Publish Embed"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
