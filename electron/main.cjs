const { app, BrowserWindow, nativeImage, Notification, desktopCapturer, ipcMain, screen, session, shell } = require("electron");
const http = require("http");
const https = require("https");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

let mainWindow = null;
let staticServer = null;
let appBaseUrl = "";
let toastWindow = null;
let toastHideTimer = null;

app.setName("GramBasket Employee");
if (process.platform === "win32") {
  app.setAppUserModelId("com.grambasket.employee");
}
// Ensure notification chimes and call ringtones always play immediately on PC even before user clicks
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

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

function getAuthStatePath() {
  return path.join(app.getPath("userData"), "gbt_auth_state.json");
}

function readAuthStateFile() {
  try {
    const p = getAuthStatePath();
    if (!fs.existsSync(p)) return null;
    const raw = fs.readFileSync(p, "utf-8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeAuthStateFile(state) {
  try {
    fs.writeFileSync(getAuthStatePath(), JSON.stringify(state || {}), "utf-8");
  } catch {
    // ignore
  }
}

function stampLastActiveOnClose() {
  const cur = readAuthStateFile();
  if (cur && cur.token) {
    cur.lastActiveAt = Date.now();
    writeAuthStateFile(cur);
  }
}

function listenFixedPort(server, ports) {
  return new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      const port = idx < ports.length ? ports[idx] : 0;
      idx += 1;
      const onError = (err) => {
        server.removeListener("listening", onListening);
        if (port !== 0 && idx <= ports.length && (err.code === "EADDRINUSE" || err.code === "EACCES")) {
          tryNext();
        } else {
          reject(err);
        }
      };
      const onListening = () => {
        server.removeListener("error", onError);
        resolve(server.address().port);
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(port, "127.0.0.1");
    };
    tryNext();
  });
}

async function startDistStaticServer() {
  if (appBaseUrl) return appBaseUrl;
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
        const reqExt = path.extname(rel).toLowerCase();
        if (
          [".js", ".mjs", ".css", ".png", ".jpg", ".jpeg", ".svg", ".ico", ".wav", ".mp3", ".woff2", ".woff", ".ttf", ".json", ".webmanifest"].includes(reqExt)
        ) {
          res.writeHead(404);
          res.end("Not Found");
          return;
        }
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
  // Fixed port range preserves Chromium localStorage origin across desktop app restarts
  const port = await listenFixedPort(staticServer, [45781, 45782, 45783, 45784, 45785]);
  appBaseUrl = `http://127.0.0.1:${port}`;
  return appBaseUrl;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getLogoDataUri() {
  try {
    const p = path.join(__dirname, "icon.png");
    if (fs.existsSync(p)) {
      const buf = fs.readFileSync(p);
      return `data:image/png;base64,${buf.toString("base64")}`;
    }
  } catch {
    // ignore
  }
  return "";
}

function resolveToastIconPath() {
  try {
    const src = path.join(__dirname, "icon.png");
    const dst = path.join(app.getPath("userData"), "gbt_toast_icon.png");
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst);
      return dst;
    }
  } catch {
    // fallback
  }
  return path.join(__dirname, "icon.png");
}

function showCustomDesktopToast(payload) {
  try {
    let display = screen.getPrimaryDisplay();
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        display = screen.getDisplayNearestPoint(mainWindow.getBounds());
      } catch {
        // use primary
      }
    }
    const { width, height, x, y } = display.workArea;
    const toastW = 390;
    const toastH = 114;
    const left = Math.round(x + width - toastW - 18);
    const top = Math.round(y + height - toastH - 18);
    const iconPath = path.join(__dirname, process.platform === "win32" ? "icon.ico" : "icon.png");

    if (toastWindow && !toastWindow.isDestroyed()) {
      toastWindow.close();
      toastWindow = null;
    }

    toastWindow = new BrowserWindow({
      width: toastW,
      height: toastH,
      x: left,
      y: top,
      frame: false,
      transparent: false,
      backgroundColor: "#0f172a",
      hasShadow: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      focusable: false,
      show: false,
      icon: iconPath,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    toastWindow.setAlwaysOnTop(true, "screen-saver");

    const logoUri = getLogoDataUri();
    const title = escapeHtml(payload?.title || "GramBasket Employee");
    const body = escapeHtml(payload?.body || "");
    const tag = escapeHtml(payload?.category || "GramBasket Workspace");

    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      *{box-sizing:border-box;margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}
      html,body{background:#0f172a;overflow:hidden;height:100%;}
      .card{background:linear-gradient(135deg,#0f172a 0%,#1e1b4b 100%);color:#f8fafc;border:1px solid rgba(129,140,248,.65);padding:14px 16px;display:flex;align-items:center;gap:12px;cursor:pointer;height:100%;width:100%;}
      .logo{width:44px;height:44px;border-radius:11px;object-fit:contain;background:#fff;padding:3px;flex-shrink:0;}
      .meta{flex:1;min-width:0;}
      .badge{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#a5b4fc;margin-bottom:3px;}
      .title{font-size:13px;font-weight:800;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:3px;}
      .body{font-size:12px;color:#cbd5e1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.35;}
    </style></head><body>
      <div class="card">
        ${logoUri ? `<img class="logo" src="${logoUri}" alt="GramBasket"/>` : ""}
        <div class="meta">
          <div class="badge">${tag}</div>
          <div class="title">${title}</div>
          <div class="body">${body}</div>
        </div>
      </div>
    </body></html>`;

    const revealToast = () => {
      if (toastWindow && !toastWindow.isDestroyed()) {
        toastWindow.setAlwaysOnTop(true, "screen-saver");
        toastWindow.showInactive();
        if (typeof toastWindow.moveTop === "function") toastWindow.moveTop();
      }
    };

    toastWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    toastWindow.once("ready-to-show", revealToast);
    toastWindow.on("closed", () => {
      toastWindow = null;
    });

    toastWindow.webContents.on("did-finish-load", () => {
      revealToast();
      toastWindow?.webContents.executeJavaScript(`
        document.querySelector('.card')?.addEventListener('click', () => {
          document.title = 'GBT_OPEN';
        });
      `).catch(() => {});
    });
    toastWindow.on("page-title-updated", (_e, t) => {
      if (t === "GBT_OPEN" && mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.flashFrame(false);
        if (payload?.linkPath) {
          mainWindow.webContents.send("gbt:navigate", payload.linkPath);
        }
      }
    });

    if (toastHideTimer) clearTimeout(toastHideTimer);
    toastHideTimer = setTimeout(() => {
      if (toastWindow && !toastWindow.isDestroyed()) {
        toastWindow.close();
        toastWindow = null;
      }
    }, 6500);
    return true;
  } catch {
    return false;
  }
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
    backgroundColor: "#0f172a",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.on("close", () => {
    stampLastActiveOnClose();
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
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

  const attachChildWindowHandlers = (win) => {
    win.webContents.setWindowOpenHandler(({ url }) => {
      const isInternal = (appBaseUrl && url.startsWith(appBaseUrl)) || (process.env.VITE_DEV_URL && url.startsWith(process.env.VITE_DEV_URL));
      if (isInternal) {
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            width: 1240,
            height: 780,
            minWidth: 760,
            minHeight: 540,
            title: "GramBasket Call & Meet",
            icon: iconPath,
            backgroundColor: "#1b1c20",
            autoHideMenuBar: true,
            webPreferences: {
              preload: path.join(__dirname, "preload.cjs"),
              contextIsolation: true,
              nodeIntegration: false,
              backgroundThrottling: false,
            },
          },
        };
      }
      if (url.startsWith("http://") || url.startsWith("https://")) {
        shell.openExternal(url);
        return { action: "deny" };
      }
      return { action: "allow" };
    });
    win.webContents.on("did-create-window", (childWin) => {
      attachChildWindowHandlers(childWin);
    });
  };
  attachChildWindowHandlers(mainWindow);

  const devUrl = process.env.VITE_DEV_URL;
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const baseUrl = await startDistStaticServer();
    await mainWindow.loadURL(`${baseUrl}/`);
  }
}

ipcMain.on("gbt:get-auth-sync", (evt) => {
  evt.returnValue = readAuthStateFile();
});

ipcMain.on("gbt:set-auth", (_evt, payload) => {
  writeAuthStateFile(payload);
});

ipcMain.on("gbt:clear-auth", () => {
  writeAuthStateFile({});
});

ipcMain.on("gbt:set-badge", (_evt, payload) => {
  try {
    const count = Math.max(0, parseInt(payload?.count || 0, 10) || 0);
    if (typeof app.setBadgeCount === "function") {
      app.setBadgeCount(count);
    }
    if (mainWindow && !mainWindow.isDestroyed() && typeof mainWindow.setOverlayIcon === "function") {
      if (count > 0 && payload?.dataUrl) {
        const img = nativeImage.createFromDataURL(payload.dataUrl);
        if (!img.isEmpty()) {
          mainWindow.setOverlayIcon(img, `${count} unread notification${count === 1 ? "" : "s"}`);
          return;
        }
      }
      mainWindow.setOverlayIcon(null, "");
    }
  } catch {
    // ignore badge overlay error
  }
});

ipcMain.on("gbt:notify", (_evt, payload) => {
  try {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFocused()) {
      mainWindow.flashFrame(true);
    }
    const shown = showCustomDesktopToast(payload);
    if (!shown && Notification.isSupported()) {
      const n = new Notification({
        title: payload?.title || "GramBasket Employee",
        body: payload?.body || "",
        icon: resolveToastIconPath(),
        silent: true,
      });
      n.on("click", () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
          mainWindow.flashFrame(false);
          if (payload?.linkPath) {
            mainWindow.webContents.send("gbt:navigate", payload.linkPath);
          }
        }
      });
      n.show();
    }
  } catch {
    // ignore
  }
});

function cleanupOldWindowsInstallers(keepPath = "") {
  try {
    const updatesDir = path.join(app.getPath("userData"), "updates");
    if (fs.existsSync(updatesDir)) {
      for (const entry of fs.readdirSync(updatesDir)) {
        const full = path.join(updatesDir, entry);
        if (full !== keepPath && /\.exe$/i.test(entry)) {
          try {
            fs.unlinkSync(full);
          } catch {
            // ignore locked file
          }
        }
      }
    }
    const downloadsDir = app.getPath("downloads");
    if (downloadsDir && fs.existsSync(downloadsDir)) {
      for (const entry of fs.readdirSync(downloadsDir)) {
        if (/^GramBasket-Employee-Setup.*\.exe$/i.test(entry)) {
          const full = path.join(downloadsDir, entry);
          if (full !== keepPath) {
            try {
              fs.unlinkSync(full);
            } catch {
              // ignore
            }
          }
        }
      }
    }
  } catch {
    // ignore cleanup error
  }
}

function downloadFileWithRedirects(targetUrl, destPath, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const mod = targetUrl.startsWith("https://") ? https : http;
    const req = mod.get(targetUrl, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirectsLeft > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, targetUrl).toString();
        downloadFileWithRedirects(nextUrl, destPath, redirectsLeft - 1).then(resolve).catch(reject);
        return;
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        reject(new Error(`Download failed (${res.statusCode})`));
        return;
      }
      const out = fs.createWriteStream(destPath);
      res.pipe(out);
      out.on("finish", () => {
        out.close(() => resolve(destPath));
      });
      out.on("error", (err) => {
        try {
          fs.unlinkSync(destPath);
        } catch {}
        reject(err);
      });
    });
    req.on("error", reject);
  });
}

ipcMain.handle("gbt:install-update", async (_evt, payload) => {
  const url = String(payload?.downloadUrl || "").trim();
  const safeVer = String(payload?.version || "latest").replace(/[^a-zA-Z0-9._-]/g, "");
  if (!url || (!url.startsWith("https://") && !url.startsWith("http://"))) {
    return { ok: false, error: "Invalid installer URL." };
  }
  try {
    const updatesDir = path.join(app.getPath("userData"), "updates");
    fs.mkdirSync(updatesDir, { recursive: true });
    cleanupOldWindowsInstallers();
    const installerPath = path.join(updatesDir, `GramBasket-Employee-Setup-${safeVer}.exe`);
    await downloadFileWithRedirects(url, installerPath);
    // Launch installer detached so NSIS replaces old installation & deletes old version cleanly
    const child = spawn(installerPath, [], {
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    setTimeout(() => {
      app.quit();
    }, 600);
    return { ok: true, installerPath };
  } catch (err) {
    return { ok: false, error: err?.message || "Update download failed." };
  }
});

app.whenReady().then(() => {
  cleanupOldWindowsInstallers();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  stampLastActiveOnClose();
  if (staticServer) {
    try {
      staticServer.close();
    } catch {
      // ignore
    }
  }
  if (process.platform !== "darwin") app.quit();
});
