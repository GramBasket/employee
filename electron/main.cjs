const { app, BrowserWindow, Notification, desktopCapturer, ipcMain, session, shell } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

let mainWindow = null;
let staticServer = null;
let appBaseUrl = "";

app.setName("GramBasket Employee");
if (process.platform === "win32") {
  app.setAppUserModelId("com.grambasket.employee");
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json",
};

function startDistStaticServer() {
  return new Promise((resolve, reject) => {
    if (appBaseUrl) {
      resolve(appBaseUrl);
      return;
    }
    const distDir = path.resolve(__dirname, "..", "dist");
    staticServer = http.createServer((req, res) => {
      try {
        const cleanUrl = (req.url || "/").split("?")[0];
        let rel = decodeURIComponent(cleanUrl).replace(/^\/+/, "");
        if (!rel) rel = "index.html";
        let filePath = path.resolve(distDir, rel);
        if (!filePath.startsWith(distDir)) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          // SPA client-side route fallback so BrowserRouter paths (/login, /dashboard, /chat, /meet) render cleanly
          filePath = path.join(distDir, "index.html");
        }
        const ext = path.extname(filePath).toLowerCase();
        const mime = MIME_TYPES[ext] || "application/octet-stream";
        res.writeHead(200, { "Content-Type": mime, "Cache-Control": "no-cache" });
        fs.createReadStream(filePath).pipe(res);
      } catch {
        res.writeHead(500);
        res.end("Internal Server Error");
      }
    });
    staticServer.on("error", reject);
    staticServer.listen(0, "127.0.0.1", () => {
      const addr = staticServer.address();
      appBaseUrl = `http://127.0.0.1:${addr.port}`;
      resolve(appBaseUrl);
    });
  });
}

async function createWindow() {
  const iconPath = path.join(__dirname, process.platform === "win32" ? "icon.ico" : "icon.png");
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "GramBasket Employee",
    icon: iconPath,
    backgroundColor: "#f8fafc",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  // Allow camera, microphone, notifications, and screen share inside Electron app
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    const allowed = new Set([
      "media",
      "audioCapture",
      "videoCapture",
      "notifications",
      "display-capture",
      "fullscreen",
      "clipboard-sanitized-write",
    ]);
    return allowed.has(permission);
  });
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = new Set([
      "media",
      "audioCapture",
      "videoCapture",
      "mediaKeySystem",
      "notifications",
      "display-capture",
      "fullscreen",
      "clipboard-sanitized-write",
    ]);
    callback(allowed.has(permission));
  });

  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ["screen", "window"] });
      if (sources.length > 0) {
        callback({ video: sources[0], audio: "loopback" });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (appBaseUrl && url.startsWith(appBaseUrl)) {
      return { action: "allow" };
    }
    if (url.startsWith("http://") || url.startsWith("https://")) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  const devUrl = process.env.VITE_DEV_URL;
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const baseUrl = await startDistStaticServer();
    await mainWindow.loadURL(`${baseUrl}/`);
  }
}

function resolveToastIconPath() {
  try {
    const src = path.join(__dirname, "icon.png");
    const dst = path.join(app.getPath("userData"), "gbt_toast_icon.png");
    if (fs.existsSync(src)) {
      if (!fs.existsSync(dst)) {
        fs.copyFileSync(src, dst);
      }
      return dst;
    }
  } catch {
    // fallback
  }
  return path.join(__dirname, "icon.png");
}

ipcMain.on("gbt:notify", (_evt, payload) => {
  try {
    if (mainWindow && !mainWindow.isFocused()) {
      mainWindow.flashFrame(true);
    }
    if (Notification.isSupported()) {
      const n = new Notification({
        title: payload?.title || "GramBasket Employee",
        body: payload?.body || "",
        icon: resolveToastIconPath(),
        silent: false,
      });
      n.on("click", () => {
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
          mainWindow.flashFrame(false);
        }
      });
      n.show();
    }
  } catch {
    // ignore
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (staticServer) {
    try {
      staticServer.close();
    } catch {
      // ignore
    }
  }
  if (process.platform !== "darwin") app.quit();
});
