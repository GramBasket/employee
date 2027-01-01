import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ThemeProvider } from "./utils/theme";
import { PlatformDialogHost } from "./components/PlatformDialog";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider>
      <PlatformDialogHost>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </PlatformDialogHost>
    </ThemeProvider>
  </React.StrictMode>
);
