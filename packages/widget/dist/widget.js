var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
const DEFAULT_CONFIG = {
  agentId: "",
  vapiApiKey: "",
  color: "#007bff",
  position: "bottom-right",
  locale: "en",
  theme: "auto",
  radius: 12,
  zIndex: 999999,
  apiUrl: "https://api.vapi.ai",
  analyticsUrl: "/api/widget-analytics"
};
function parseJSON(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
function getScriptConfig() {
  try {
    console.log("🔍 TalkAI Widget Config: Starting getScriptConfig...");
    const selectors = [
      'script[src*="widget"]',
      "script[data-agent]",
      "script[data-agent-id]"
    ];
    console.log("🔍 TalkAI Widget Config: Trying selectors:", selectors);
    for (const selector of selectors) {
      console.log(`🔍 TalkAI Widget Config: Checking selector: ${selector}`);
      const scripts = document.querySelectorAll(selector);
      console.log(`🔍 TalkAI Widget Config: Found ${scripts.length} scripts for selector "${selector}":`, scripts);
      for (let i = 0; i < scripts.length; i++) {
        const script = scripts[i];
        if (!script || !script.nodeType || script.nodeType !== Node.ELEMENT_NODE || typeof script.getAttribute !== "function") {
          console.warn("TalkAI Widget Config: Invalid script element found at index", i, script);
          continue;
        }
        try {
          console.log("🔍 TalkAI Widget Config: Processing script element:", script);
          console.log("🔍 TalkAI Widget Config: Script src:", script.getAttribute("src"));
          console.log("🔍 TalkAI Widget Config: Script data-agent:", script.getAttribute("data-agent"));
          console.log("🔍 TalkAI Widget Config: Script data-agent-id:", script.getAttribute("data-agent-id"));
          const config = {};
          const agentId = script.getAttribute("data-agent") || script.getAttribute("data-agent-id");
          console.log("🔍 TalkAI Widget Config: Extracted agentId:", agentId);
          if (agentId) config.agentId = agentId;
          const color = script.getAttribute("data-color") || script.getAttribute("data-primary");
          if (color) config.color = color;
          const position = script.getAttribute("data-position");
          if (position) config.position = position;
          const logoUrl = script.getAttribute("data-logo") || script.getAttribute("data-logo-url");
          if (logoUrl) config.logoUrl = logoUrl;
          const locale = script.getAttribute("data-locale") || script.getAttribute("data-language");
          if (locale) config.locale = locale;
          const theme = script.getAttribute("data-theme");
          if (theme) config.theme = theme;
          const radius = script.getAttribute("data-radius");
          if (radius) config.radius = parseInt(radius, 10);
          const zIndex = script.getAttribute("data-z-index");
          if (zIndex) config.zIndex = parseInt(zIndex, 10);
          const jsonConfig = script.getAttribute("data-config");
          if (jsonConfig) {
            const parsed = parseJSON(jsonConfig);
            if (parsed) Object.assign(config, parsed);
          }
          if (config.agentId) {
            console.log("TalkAI Widget: Found script config:", config);
            return config;
          }
        } catch (scriptError) {
          console.error("TalkAI Widget Config: Error processing script element:", scriptError);
        }
      }
    }
    console.log("TalkAI Widget: No script config found");
    return null;
  } catch (error) {
    console.error("TalkAI Widget: Error parsing script config:", error);
    return null;
  }
}
function getIframeConfig() {
  const iframes = document.querySelectorAll("iframe[data-widget]");
  for (const iframe of iframes) {
    const config = {};
    const agentId = iframe.getAttribute("data-agent") || iframe.getAttribute("data-agent-id");
    if (agentId) config.agentId = agentId;
    const color = iframe.getAttribute("data-color") || iframe.getAttribute("data-primary");
    if (color) config.color = color;
    const position = iframe.getAttribute("data-position");
    if (position) config.position = position;
    const jsonConfig = iframe.getAttribute("data-config");
    if (jsonConfig) {
      const parsed = parseJSON(jsonConfig);
      if (parsed) Object.assign(config, parsed);
    }
    if (config.agentId) {
      return config;
    }
  }
  return null;
}
function getQueryConfig() {
  const params = new URLSearchParams(window.location.search);
  const config = {};
  const agentId = params.get("agent") || params.get("agentId");
  if (agentId) config.agentId = agentId;
  const color = params.get("color") || params.get("primary");
  if (color) config.color = color;
  const position = params.get("position");
  if (position) config.position = position;
  const locale = params.get("locale") || params.get("language");
  if (locale) config.locale = locale;
  return Object.keys(config).length > 0 ? config : null;
}
function getWindowConfig() {
  return window.WIDGET_CONFIG || null;
}
function mergeConfigs(configs) {
  const merged = { ...DEFAULT_CONFIG };
  for (const { config } of configs.reverse()) {
    if (config) {
      Object.assign(merged, config);
    }
  }
  return merged;
}
function validateConfig(config) {
  const errors = [];
  if (!config.agentId) {
    errors.push("agentId is required");
  }
  if (config.position && !["bottom-right", "bottom-left", "top-right", "top-left"].includes(config.position)) {
    errors.push("Invalid position value");
  }
  if (config.theme && !["light", "dark", "auto"].includes(config.theme)) {
    errors.push("Invalid theme value");
  }
  if (config.radius && (config.radius < 0 || config.radius > 50)) {
    errors.push("Radius must be between 0 and 50");
  }
  if (config.zIndex && config.zIndex < 0) {
    errors.push("zIndex must be positive");
  }
  return errors;
}
function parseConfig(options) {
  console.log("🔍 TalkAI Widget Config: Starting parseConfig...");
  const configs = [
    { source: "window", config: getWindowConfig() },
    { source: "query", config: getQueryConfig() },
    { source: "iframe", config: getIframeConfig() },
    { source: "script", config: getScriptConfig() },
    { source: "options", config: options || null }
  ];
  console.log("🔍 TalkAI Widget Config: All configs:", configs);
  const config = mergeConfigs(configs);
  const errors = validateConfig(config);
  const sources = configs.filter(({ config: config2 }) => config2 !== null).map(({ source, config: config2 }, index) => ({
    type: source,
    data: config2,
    priority: index
  }));
  return {
    config,
    sources,
    errors
  };
}
function createWidgetButton(config) {
  const button = document.createElement("button");
  button.id = "talkai-widget-button";
  button.className = "talkai-widget-button";
  button.setAttribute("aria-label", "Open voice chat");
  button.setAttribute("type", "button");
  button.innerHTML = `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
      <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
    </svg>
  `;
  applyButtonStyles(button, config);
  return button;
}
function createWidgetModal(config) {
  const modal = document.createElement("div");
  modal.id = "talkai-widget-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Voice chat");
  modal.innerHTML = `
    <div class="talkai-widget-header">
      <div class="talkai-widget-title">
        ${config.logoUrl ? `<img src="${config.logoUrl}" alt="Logo" class="talkai-widget-logo">` : ""}
        <span>Voice Assistant</span>
      </div>
      <button class="talkai-widget-close" aria-label="Close chat">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
          <path d="M10 8.586L2.929 1.515 1.515 2.929 8.586 10l-7.071 7.071 1.414 1.414L10 11.414l7.071 7.071 1.414-1.414L11.414 10l7.071-7.071-1.414-1.414L10 8.586z"/>
        </svg>
      </button>
    </div>
    <div class="talkai-widget-content">
      <div class="talkai-widget-status">
        <div class="talkai-widget-status-indicator"></div>
        <span class="talkai-widget-status-text">Ready to chat</span>
      </div>
      <div class="talkai-widget-controls">
        <button class="talkai-widget-start-btn" aria-label="Start voice chat">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
            <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
          </svg>
          <span>Start Conversation</span>
        </button>
        <button class="talkai-widget-stop-btn" aria-label="Stop voice chat" style="display: none;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="6" width="12" height="12"/>
          </svg>
          <span>End Conversation</span>
        </button>
      </div>
    </div>
  `;
  applyModalStyles(modal, config);
  return modal;
}
function applyButtonStyles(button, config) {
  const { position, color, radius, zIndex } = config;
  button.classList.add(`position-${position}`);
  Object.assign(button.style, {
    position: "fixed",
    width: "60px",
    height: "60px",
    borderRadius: `${radius}px`,
    border: "none",
    backgroundColor: color,
    color: "white",
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(0, 0, 0, 0.15)",
    zIndex: zIndex.toString(),
    transition: "all 0.3s ease",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  });
  const positions = {
    "bottom-right": { bottom: "20px", right: "20px" },
    "bottom-left": { bottom: "20px", left: "20px" },
    "top-right": { top: "20px", right: "20px" },
    "top-left": { top: "20px", left: "20px" }
  };
  Object.assign(button.style, positions[position]);
  button.addEventListener("mouseenter", () => {
    button.style.transform = "scale(1.1)";
    button.style.boxShadow = "0 6px 20px rgba(0, 0, 0, 0.25)";
  });
  button.addEventListener("mouseleave", () => {
    button.style.transform = "scale(1)";
    button.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.15)";
  });
}
function applyModalStyles(modal, config) {
  const { position, radius, zIndex, theme } = config;
  Object.assign(modal.style, {
    position: "fixed",
    width: "360px",
    height: "480px",
    borderRadius: `${radius}px`,
    backgroundColor: theme === "dark" ? "#1a1a1a" : "#ffffff",
    color: theme === "dark" ? "#ffffff" : "#000000",
    boxShadow: "0 10px 40px rgba(0, 0, 0, 0.15)",
    zIndex: (zIndex + 1).toString(),
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    border: theme === "dark" ? "1px solid #333" : "1px solid #e0e0e0",
    display: "none",
    flexDirection: "column",
    overflow: "hidden"
  });
  const positions = {
    "bottom-right": { bottom: "100px", right: "20px" },
    "bottom-left": { bottom: "100px", left: "20px" },
    "top-right": { top: "100px", right: "20px" },
    "top-left": { top: "100px", left: "20px" }
  };
  Object.assign(modal.style, positions[position]);
  styleModalElements(modal, config);
}
function styleModalElements(modal, config) {
  const { color, theme } = config;
  const header = modal.querySelector(".talkai-widget-header");
  if (header) {
    Object.assign(header.style, {
      padding: "16px 20px",
      borderBottom: theme === "dark" ? "1px solid #333" : "1px solid #e0e0e0",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: theme === "dark" ? "#2a2a2a" : "#f8f9fa"
    });
  }
  const title = modal.querySelector(".talkai-widget-title");
  if (title) {
    Object.assign(title.style, {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontWeight: "600",
      fontSize: "16px"
    });
  }
  const logo = modal.querySelector(".talkai-widget-logo");
  if (logo) {
    Object.assign(logo.style, {
      width: "24px",
      height: "24px",
      borderRadius: "4px"
    });
  }
  const closeBtn = modal.querySelector(".talkai-widget-close");
  if (closeBtn) {
    Object.assign(closeBtn.style, {
      background: "none",
      border: "none",
      cursor: "pointer",
      padding: "4px",
      borderRadius: "4px",
      color: theme === "dark" ? "#ccc" : "#666",
      transition: "background-color 0.2s"
    });
    closeBtn.addEventListener("mouseenter", () => {
      closeBtn.style.backgroundColor = theme === "dark" ? "#333" : "#f0f0f0";
    });
    closeBtn.addEventListener("mouseleave", () => {
      closeBtn.style.backgroundColor = "transparent";
    });
  }
  const content = modal.querySelector(".talkai-widget-content");
  if (content) {
    Object.assign(content.style, {
      flex: "1",
      padding: "20px",
      display: "flex",
      flexDirection: "column",
      gap: "20px"
    });
  }
  const status = modal.querySelector(".talkai-widget-status");
  if (status) {
    Object.assign(status.style, {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "12px",
      borderRadius: "8px",
      backgroundColor: theme === "dark" ? "#2a2a2a" : "#f8f9fa"
    });
  }
  const indicator = modal.querySelector(".talkai-widget-status-indicator");
  if (indicator) {
    Object.assign(indicator.style, {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      backgroundColor: "#10b981"
    });
  }
  const controls = modal.querySelector(".talkai-widget-controls");
  if (controls) {
    Object.assign(controls.style, {
      display: "flex",
      flexDirection: "column",
      gap: "12px"
    });
  }
  const buttons = modal.querySelectorAll(".talkai-widget-start-btn, .talkai-widget-stop-btn");
  buttons.forEach((btn) => {
    const button = btn;
    Object.assign(button.style, {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      padding: "12px 16px",
      border: "none",
      borderRadius: "8px",
      backgroundColor: color,
      color: "white",
      fontSize: "14px",
      fontWeight: "500",
      cursor: "pointer",
      transition: "background-color 0.2s"
    });
    button.addEventListener("mouseenter", () => {
      button.style.backgroundColor = adjustColor(color, -20);
    });
    button.addEventListener("mouseleave", () => {
      button.style.backgroundColor = color;
    });
  });
}
function adjustColor(color, amount) {
  const usePound = color[0] === "#";
  const col = usePound ? color.slice(1) : color;
  const num = parseInt(col, 16);
  let r = (num >> 16) + amount;
  let g = (num >> 8 & 255) + amount;
  let b = (num & 255) + amount;
  r = r > 255 ? 255 : r < 0 ? 0 : r;
  g = g > 255 ? 255 : g < 0 ? 0 : g;
  b = b > 255 ? 255 : b < 0 ? 0 : b;
  return (usePound ? "#" : "") + (r << 16 | g << 8 | b).toString(16).padStart(6, "0");
}
function showModal(modal) {
  modal.style.display = "flex";
  requestAnimationFrame(() => {
    modal.style.opacity = "1";
    modal.style.transform = "scale(1)";
  });
}
function hideModal(modal) {
  modal.style.opacity = "0";
  modal.style.transform = "scale(0.95)";
  setTimeout(() => {
    modal.style.display = "none";
  }, 200);
}
function updateStatus(modal, status, color) {
  const indicator = modal.querySelector(".talkai-widget-status-indicator");
  const text = modal.querySelector(".talkai-widget-status-text");
  if (indicator) {
    indicator.style.backgroundColor = color;
  }
  if (text) {
    text.textContent = status;
  }
}
function toggleButtons(modal, showStart) {
  const startBtn = modal.querySelector(".talkai-widget-start-btn");
  const stopBtn = modal.querySelector(".talkai-widget-stop-btn");
  if (startBtn) {
    startBtn.style.display = showStart ? "flex" : "none";
  }
  if (stopBtn) {
    stopBtn.style.display = showStart ? "none" : "flex";
  }
}
class VapiClient {
  constructor(config) {
    __publicField(this, "config");
    __publicField(this, "currentSession", null);
    __publicField(this, "eventListeners", /* @__PURE__ */ new Map());
    __publicField(this, "vapiSDK", null);
    __publicField(this, "vapiInstance", null);
    this.config = config;
  }
  /**
   * Initialize VAPI client
   */
  async initialize() {
    try {
      await this.loadVapiSDK();
      this.vapiInstance = this.vapiSDK.run({
        apiKey: this.config.vapiApiKey || "your-public-key",
        // TODO: Get from config
        assistant: this.config.agentId,
        assistantOverrides: {
          // Optional overrides
        },
        config: {
          // Hide the default button since we have our own
          position: "bottom-right",
          zIndex: -1,
          // Hide behind our widget
          idle: {
            color: "transparent",
            type: "round"
          }
        }
      });
      this.setupVapiEventListeners();
      console.log("VAPI client initialized successfully");
    } catch (error) {
      console.error("Failed to initialize VAPI client:", error);
      throw error;
    }
  }
  /**
   * Load VAPI SDK from CDN (HTML script tag version)
   */
  async loadVapiSDK() {
    return new Promise((resolve, reject) => {
      if (window.vapiSDK) {
        this.vapiSDK = window.vapiSDK;
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/gh/VapiAI/html-script-tag@latest/dist/assets/index.js";
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (window.vapiSDK) {
          this.vapiSDK = window.vapiSDK;
          resolve();
        } else {
          reject(new Error("VAPI SDK failed to load"));
        }
      };
      script.onerror = () => reject(new Error("Failed to load VAPI SDK"));
      document.head.appendChild(script);
    });
  }
  /**
   * Set up VAPI SDK event listeners
   */
  setupVapiEventListeners() {
    if (!this.vapiInstance) return;
    this.vapiInstance.on("call-start", () => {
      console.log("VAPI call started");
      this.currentSession = {
        id: "vapi-session-" + Date.now(),
        status: "connected",
        start: this.startCall.bind(this),
        stop: this.stopCall.bind(this),
        on: this.on.bind(this),
        off: this.off.bind(this)
      };
      this.emit("session-started");
      this.emit("session-connected", this.currentSession);
    });
    this.vapiInstance.on("call-end", () => {
      console.log("VAPI call ended");
      this.emit("session-ended");
      if (this.currentSession) {
        this.currentSession.status = "disconnected";
      }
      this.currentSession = null;
    });
    this.vapiInstance.on("speech-start", () => {
      this.emit("speech-start");
    });
    this.vapiInstance.on("speech-end", () => {
      this.emit("speech-end");
    });
    this.vapiInstance.on("volume-level", (level) => {
      this.emit("volume-change", { level });
    });
    this.vapiInstance.on("message", (message) => {
      if (message.type === "transcript") {
        this.emit("transcript", message);
      } else if (message.type === "function-call") {
        this.emit("reply", message);
      }
    });
    this.vapiInstance.on("error", (error) => {
      console.error("VAPI error:", error);
      this.emit("error", error);
    });
  }
  /**
   * Start a voice session
   */
  async startSession() {
    if (!this.vapiInstance) {
      throw new Error("VAPI client not initialized");
    }
    if (this.currentSession) {
      throw new Error("Session already active");
    }
    try {
      this.vapiInstance.start();
      const session = {
        id: "vapi-session-" + Date.now(),
        status: "connecting",
        start: this.startCall.bind(this),
        stop: this.stopCall.bind(this),
        on: this.on.bind(this),
        off: this.off.bind(this)
      };
      this.currentSession = session;
      this.trackAnalytics("session_started");
      return session;
    } catch (error) {
      console.error("Failed to start session:", error);
      this.currentSession = null;
      throw error;
    }
  }
  /**
   * Stop the current voice session
   */
  async stopSession() {
    if (!this.currentSession || !this.vapiInstance) {
      return;
    }
    try {
      this.vapiInstance.stop();
      this.currentSession.status = "disconnected";
      this.emit("session-disconnected");
      this.currentSession = null;
    } catch (error) {
      console.error("Failed to stop session:", error);
      throw error;
    }
  }
  /**
   * Get current session
   */
  getCurrentSession() {
    return this.currentSession;
  }
  /**
   * Check if session is active
   */
  isSessionActive() {
    var _a, _b;
    return ((_a = this.vapiInstance) == null ? void 0 : _a.isActive()) || ((_b = this.currentSession) == null ? void 0 : _b.status) === "connected";
  }
  /**
   * Internal start call method
   */
  async startCall() {
  }
  /**
   * Internal stop call method
   */
  async stopCall() {
    await this.stopSession();
  }
  /**
   * Add event listener
   */
  on(event, callback) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event).push(callback);
  }
  /**
   * Remove event listener
   */
  off(event, callback) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }
  /**
   * Emit event to all listeners
   */
  emit(event, ...args) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach((callback) => {
        try {
          callback(...args);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      });
    }
  }
  /**
   * Track analytics event
   */
  trackAnalytics(type, metadata) {
    var _a;
    const event = {
      id: crypto.randomUUID(),
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      type,
      agentId: this.config.agentId,
      sessionId: ((_a = this.currentSession) == null ? void 0 : _a.id) || null,
      metadata: {
        userAgent: navigator.userAgent,
        url: window.location.href,
        ...metadata
      }
    };
    this.sendAnalytics(event).catch((error) => {
      console.warn("Failed to send analytics:", error);
    });
  }
  /**
   * Send analytics event to server
   */
  async sendAnalytics(event) {
    try {
      const response = await fetch(this.config.analyticsUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(event)
      });
      if (!response.ok) {
        throw new Error(`Analytics request failed: ${response.status}`);
      }
    } catch (error) {
      console.debug("Analytics error:", error);
    }
  }
  /**
   * Destroy the client and clean up resources
   */
  destroy() {
    if (this.vapiInstance) {
      this.vapiInstance.stop();
    }
    this.eventListeners.clear();
    this.currentSession = null;
    this.vapiInstance = null;
    this.vapiSDK = null;
  }
}
function createVapiClient(config) {
  return new VapiClient(config);
}
class SpeechDetector {
  constructor(config = {}) {
    __publicField(this, "recognition", null);
    __publicField(this, "config");
    __publicField(this, "isListening", false);
    __publicField(this, "eventListeners", /* @__PURE__ */ new Map());
    this.config = {
      keywords: ["hey assistant", "voice chat", "start call"],
      language: "en-US",
      continuous: true,
      interimResults: true,
      confidenceThreshold: 0.7,
      ...config
    };
  }
  /**
   * Check if Web Speech API is supported
   */
  static isSupported() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  /**
   * Initialize speech recognition
   */
  initialize() {
    if (!SpeechDetector.isSupported()) {
      console.warn("Web Speech API not supported in this browser");
      return false;
    }
    try {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = this.config.continuous;
      this.recognition.interimResults = this.config.interimResults;
      this.recognition.lang = this.config.language;
      this.recognition.maxAlternatives = 3;
      this.setupEventListeners();
      return true;
    } catch (error) {
      console.error("Failed to initialize speech recognition:", error);
      return false;
    }
  }
  /**
   * Start listening for keywords
   */
  async startListening() {
    if (!this.recognition) {
      throw new Error("Speech recognition not initialized");
    }
    if (this.isListening) {
      return;
    }
    try {
      this.recognition.start();
      this.isListening = true;
      this.emit("listening-started");
    } catch (error) {
      console.error("Failed to start speech recognition:", error);
      throw error;
    }
  }
  /**
   * Stop listening for keywords
   */
  stopListening() {
    if (!this.recognition || !this.isListening) {
      return;
    }
    try {
      this.recognition.stop();
      this.isListening = false;
      this.emit("listening-stopped");
    } catch (error) {
      console.error("Failed to stop speech recognition:", error);
    }
  }
  /**
   * Update configuration
   */
  updateConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
    if (this.recognition) {
      this.recognition.lang = this.config.language;
      this.recognition.continuous = this.config.continuous;
      this.recognition.interimResults = this.config.interimResults;
    }
  }
  /**
   * Check if currently listening
   */
  isCurrentlyListening() {
    return this.isListening;
  }
  /**
   * Set up speech recognition event listeners
   */
  setupEventListeners() {
    if (!this.recognition) return;
    this.recognition.addEventListener("result", (event) => {
      this.handleSpeechResult(event);
    });
    this.recognition.addEventListener("error", (event) => {
      console.error("Speech recognition error:", event.error);
      this.emit("error", event.error);
      this.isListening = false;
    });
    this.recognition.addEventListener("start", () => {
      console.log("Speech recognition started");
      this.isListening = true;
      this.emit("listening-started");
    });
    this.recognition.addEventListener("end", () => {
      console.log("Speech recognition ended");
      this.isListening = false;
      this.emit("listening-stopped");
      if (this.config.continuous && this.isListening) {
        setTimeout(() => {
          this.startListening().catch(console.error);
        }, 100);
      }
    });
    this.recognition.addEventListener("soundstart", () => {
      this.emit("sound-start");
    });
    this.recognition.addEventListener("soundend", () => {
      this.emit("sound-end");
    });
    this.recognition.addEventListener("speechstart", () => {
      this.emit("speech-start");
    });
    this.recognition.addEventListener("speechend", () => {
      this.emit("speech-end");
    });
  }
  /**
   * Handle speech recognition results
   */
  handleSpeechResult(event) {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result[0].transcript.toLowerCase().trim();
      const confidence = result[0].confidence;
      this.emit("transcript", {
        transcript,
        confidence,
        isFinal: result.isFinal
      });
      if (result.isFinal && confidence >= this.config.confidenceThreshold) {
        const matchedKeyword = this.findKeywordMatch(transcript);
        if (matchedKeyword) {
          this.emit("keyword-detected", {
            keyword: matchedKeyword,
            transcript,
            confidence
          });
        }
      }
    }
  }
  /**
   * Find matching keyword in transcript
   */
  findKeywordMatch(transcript) {
    for (const keyword of this.config.keywords) {
      if (transcript.includes(keyword.toLowerCase())) {
        return keyword;
      }
    }
    return null;
  }
  /**
   * Add event listener
   */
  on(event, callback) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event).push(callback);
  }
  /**
   * Remove event listener
   */
  off(event, callback) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }
  /**
   * Emit event to listeners
   */
  emit(event, ...args) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach((callback) => {
        try {
          callback(...args);
        } catch (error) {
          console.error("Error in speech event listener:", error);
        }
      });
    }
  }
  /**
   * Cleanup and destroy
   */
  destroy() {
    this.stopListening();
    this.eventListeners.clear();
    this.recognition = null;
  }
}
function createSpeechDetector(config) {
  return new SpeechDetector(config);
}
class IframeBridge {
  constructor(config = {}) {
    __publicField(this, "config");
    __publicField(this, "eventListeners", /* @__PURE__ */ new Map());
    __publicField(this, "pendingMessages", /* @__PURE__ */ new Map());
    __publicField(this, "messageId", 0);
    __publicField(this, "isInitialized", false);
    this.config = {
      allowedOrigins: ["*"],
      // Default to allow all - should be restricted in production
      timeout: 5e3,
      // 5 seconds
      enableLogging: false,
      ...config
    };
  }
  /**
   * Initialize the bridge
   */
  initialize() {
    if (this.isInitialized) {
      return;
    }
    window.addEventListener("message", this.handleMessage.bind(this));
    this.isInitialized = true;
    if (this.config.enableLogging) {
      console.log("IframeBridge initialized with config:", this.config);
    }
  }
  /**
   * Send a message to the target window/iframe
   */
  async sendMessage(type, payload, targetWindow) {
    if (!this.isInitialized) {
      throw new Error("Bridge not initialized");
    }
    const messageId = this.generateMessageId();
    const message = {
      type,
      payload,
      id: messageId,
      timestamp: Date.now()
    };
    const target = targetWindow || window.parent;
    const targetOrigin = this.config.targetOrigin || "*";
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingMessages.delete(messageId);
        reject(new Error(`Message timeout: ${type}`));
      }, this.config.timeout);
      this.pendingMessages.set(messageId, {
        resolve,
        reject,
        timeout
      });
      try {
        target.postMessage(message, targetOrigin);
        if (this.config.enableLogging) {
          console.log("Sent message:", message);
        }
      } catch (error) {
        this.pendingMessages.delete(messageId);
        clearTimeout(timeout);
        reject(error);
      }
    });
  }
  /**
   * Send a message without expecting a response
   */
  postMessage(type, payload, targetWindow) {
    if (!this.isInitialized) {
      throw new Error("Bridge not initialized");
    }
    const message = {
      type,
      payload,
      timestamp: Date.now()
    };
    const target = targetWindow || window.parent;
    const targetOrigin = this.config.targetOrigin || "*";
    try {
      target.postMessage(message, targetOrigin);
      if (this.config.enableLogging) {
        console.log("Posted message:", message);
      }
    } catch (error) {
      console.error("Failed to post message:", error);
    }
  }
  /**
   * Handle incoming messages
   */
  handleMessage(event) {
    if (!this.isOriginAllowed(event.origin)) {
      if (this.config.enableLogging) {
        console.warn("Message from disallowed origin:", event.origin);
      }
      return;
    }
    if (!this.isValidMessage(event.data)) {
      if (this.config.enableLogging) {
        console.warn("Invalid message structure:", event.data);
      }
      return;
    }
    const message = event.data;
    if (this.config.enableLogging) {
      console.log("Received message:", message);
    }
    if (message.id && this.pendingMessages.has(message.id)) {
      const pending = this.pendingMessages.get(message.id);
      this.pendingMessages.delete(message.id);
      clearTimeout(pending.timeout);
      if (message.type.endsWith("-error")) {
        pending.reject(new Error(message.payload.error || "Unknown error"));
      } else {
        pending.resolve(message.payload);
      }
      return;
    }
    this.emit(message.type, message.payload, event.source);
  }
  /**
   * Check if origin is allowed
   */
  isOriginAllowed(origin) {
    if (this.config.allowedOrigins.includes("*")) {
      return true;
    }
    return this.config.allowedOrigins.some((allowed) => {
      if (allowed.startsWith("*.")) {
        const domain = allowed.substring(2);
        return origin.endsWith(domain);
      }
      return origin === allowed;
    });
  }
  /**
   * Validate message structure
   */
  isValidMessage(data) {
    return data && typeof data === "object" && typeof data.type === "string" && data.payload !== void 0;
  }
  /**
   * Generate unique message ID
   */
  generateMessageId() {
    return `msg_${++this.messageId}_${Date.now()}`;
  }
  /**
   * Add event listener
   */
  on(event, callback) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event).push(callback);
  }
  /**
   * Remove event listener
   */
  off(event, callback) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }
  /**
   * Emit event to listeners
   */
  emit(event, ...args) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach((callback) => {
        try {
          callback(...args);
        } catch (error) {
          console.error("Error in bridge event listener:", error);
        }
      });
    }
  }
  /**
   * Update configuration
   */
  updateConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
  }
  /**
   * Check if running in iframe
   */
  static isInIframe() {
    try {
      return window.self !== window.top;
    } catch (e) {
      return true;
    }
  }
  /**
   * Get parent origin (if accessible)
   */
  static getParentOrigin() {
    try {
      return window.parent.location.origin;
    } catch (e) {
      return null;
    }
  }
  /**
   * Cleanup and destroy
   */
  destroy() {
    if (this.isInitialized) {
      window.removeEventListener("message", this.handleMessage.bind(this));
      this.isInitialized = false;
    }
    this.pendingMessages.forEach((pending) => {
      clearTimeout(pending.timeout);
      pending.reject(new Error("Bridge destroyed"));
    });
    this.pendingMessages.clear();
    this.eventListeners.clear();
  }
}
const WIDGET_MESSAGES = {
  // Widget lifecycle
  WIDGET_READY: "widget-ready",
  WIDGET_OPENED: "widget-opened",
  WIDGET_CLOSED: "widget-closed",
  // Session management
  SESSION_START: "session-start",
  SESSION_END: "session-end",
  // Voice events
  TRANSCRIPT: "transcript",
  REPLY: "reply",
  // Configuration
  UPDATE_CONFIG: "update-config",
  GET_CONFIG: "get-config",
  // Responses (automatically generated)
  RESPONSE_SUFFIX: "-response"
};
function createIframeBridge(config) {
  return new IframeBridge(config);
}
function sendWidgetEvent(bridge, eventType, payload) {
  if (IframeBridge.isInIframe()) {
    bridge.postMessage(eventType, payload);
  }
}
class TalkAIWidget {
  constructor(options) {
    __publicField(this, "config");
    __publicField(this, "button", null);
    __publicField(this, "modal", null);
    __publicField(this, "vapiClient", null);
    __publicField(this, "speechDetector", null);
    __publicField(this, "iframeBridge", null);
    __publicField(this, "isOpen", false);
    __publicField(this, "eventListeners", /* @__PURE__ */ new Map());
    console.log("TalkAI Widget: Constructor called with options:", options);
    const parsed = parseConfig(options);
    if (parsed.errors.length > 0) {
      console.warn("TalkAI Widget configuration warnings:", parsed.errors);
    }
    this.config = parsed.config;
    console.log("TalkAI Widget: Final config:", this.config);
    this.init().catch((error) => {
      console.error("TalkAI Widget: Initialization failed:", error);
    });
    console.log("TalkAI Widget: Constructor completed, async init started");
  }
  /**
   * Initialize the widget
   */
  async init() {
    try {
      console.log("TalkAI Widget: Starting initialization...");
      if (!this.config.agentId) {
        throw new Error("agentId is required to initialize TalkAI Widget");
      }
      console.log("TalkAI Widget: Config validation passed");
      if (document.readyState === "loading") {
        console.log("TalkAI Widget: Waiting for DOM to load...");
        await new Promise((resolve) => {
          document.addEventListener("DOMContentLoaded", resolve);
        });
      }
      console.log("TalkAI Widget: DOM ready");
      console.log("TalkAI Widget: Creating DOM elements...");
      this.createElements();
      console.log("TalkAI Widget: DOM elements created");
      console.log("TalkAI Widget: Initializing VAPI client...");
      this.vapiClient = createVapiClient(this.config);
      await this.vapiClient.initialize();
      console.log("TalkAI Widget: VAPI client initialized");
      console.log("TalkAI Widget: Initializing speech detection...");
      this.initializeSpeechDetection();
      console.log("TalkAI Widget: Speech detection initialized");
      console.log("TalkAI Widget: Initializing iframe bridge...");
      this.initializeIframeBridge();
      console.log("TalkAI Widget: Iframe bridge initialized");
      console.log("TalkAI Widget: Setting up event listeners...");
      this.setupEventListeners();
      console.log("TalkAI Widget: Event listeners set up");
      this.emit("initialized");
      console.log("TalkAI Widget initialized successfully");
    } catch (error) {
      console.error("Failed to initialize TalkAI Widget:", error);
      this.emit("error", error);
      throw error;
    }
  }
  /**
   * Create DOM elements
   */
  createElements() {
    this.button = createWidgetButton(this.config);
    document.body.appendChild(this.button);
    this.modal = createWidgetModal(this.config);
    document.body.appendChild(this.modal);
    this.button.addEventListener("click", () => {
      this.toggle();
    });
    this.setupModalEventHandlers();
  }
  /**
   * Set up modal event handlers
   */
  setupModalEventHandlers() {
    if (!this.modal) return;
    const closeBtn = this.modal.querySelector(".talkai-widget-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        this.close();
      });
    }
    const startBtn = this.modal.querySelector(".talkai-widget-start-btn");
    if (startBtn) {
      startBtn.addEventListener("click", () => {
        this.startConversation();
      });
    }
    const stopBtn = this.modal.querySelector(".talkai-widget-stop-btn");
    if (stopBtn) {
      stopBtn.addEventListener("click", () => {
        this.stopConversation();
      });
    }
    this.modal.addEventListener("click", (e) => {
      if (e.target === this.modal) {
        this.close();
      }
    });
  }
  /**
   * Initialize speech detection
   */
  initializeSpeechDetection() {
    if (!SpeechDetector.isSupported()) {
      console.log("Speech detection not supported in this browser");
      return;
    }
    this.speechDetector = createSpeechDetector({
      keywords: ["hey assistant", "voice chat", "start call", "talk ai"],
      language: this.config.locale,
      confidenceThreshold: 0.7
    });
    if (this.speechDetector.initialize()) {
      this.speechDetector.on("keyword-detected", (data) => {
        console.log("Keyword detected:", data.keyword);
        this.emit("keyword-detected", data);
        if (!this.isOpen) {
          this.open();
        }
        if (!this.isSessionActive()) {
          this.startConversation();
        }
      });
      this.speechDetector.on("error", (error) => {
        console.warn("Speech detection error:", error);
      });
    }
  }
  /**
   * Initialize iframe bridge
   */
  initializeIframeBridge() {
    if (!IframeBridge.isInIframe()) {
      return;
    }
    this.iframeBridge = createIframeBridge({
      allowedOrigins: ["*"],
      // TODO: Restrict to specific domains in production
      enableLogging: false
    });
    this.iframeBridge.initialize();
    this.iframeBridge.on(WIDGET_MESSAGES.UPDATE_CONFIG, (payload) => {
      this.updateConfig(payload);
    });
    this.iframeBridge.on(WIDGET_MESSAGES.GET_CONFIG, () => {
      sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.GET_CONFIG + WIDGET_MESSAGES.RESPONSE_SUFFIX, this.config);
    });
    sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.WIDGET_READY, {
      agentId: this.config.agentId,
      version: "1.0.0"
    });
  }
  /**
   * Set up event listeners
   */
  setupEventListeners() {
    if (!this.vapiClient) return;
    this.vapiClient.on("session-started", () => {
      var _a;
      this.updateUIForSessionStart();
      this.emit("session-started");
      if (this.iframeBridge) {
        sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.SESSION_START, {
          sessionId: (_a = this.getCurrentSession()) == null ? void 0 : _a.id
        });
      }
    });
    this.vapiClient.on("session-ended", () => {
      this.updateUIForSessionEnd();
      this.emit("session-ended");
      if (this.iframeBridge) {
        sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.SESSION_END, {});
      }
    });
    this.vapiClient.on("session-connected", (session) => {
      this.updateUIForSessionConnected();
      this.emit("session-connected", session);
    });
    this.vapiClient.on("session-disconnected", () => {
      this.updateUIForSessionEnd();
      this.emit("session-disconnected");
    });
    this.vapiClient.on("error", (error) => {
      this.updateUIForError(error);
      this.emit("error", error);
    });
    this.vapiClient.on("speech-start", () => {
      this.updateUIForSpeechStart();
      this.emit("speech-start");
    });
    this.vapiClient.on("speech-end", () => {
      this.updateUIForSpeechEnd();
      this.emit("speech-end");
    });
    this.vapiClient.on("volume-change", (volume) => {
      this.emit("volume-change", volume);
    });
    this.vapiClient.on("transcript", (transcript) => {
      this.emit("transcript", transcript);
      if (this.iframeBridge) {
        sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.TRANSCRIPT, transcript);
      }
    });
    this.vapiClient.on("reply", (reply) => {
      this.emit("reply", reply);
      if (this.iframeBridge) {
        sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.REPLY, reply);
      }
    });
    this.vapiClient.on("message", (message) => {
      this.emit("message", message);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.isOpen) {
        this.close();
      }
    });
  }
  /**
   * Update UI for session start
   */
  updateUIForSessionStart() {
    if (!this.modal) return;
    updateStatus(this.modal, "Connecting...", "#f59e0b");
    toggleButtons(this.modal, false);
  }
  /**
   * Update UI for session connected
   */
  updateUIForSessionConnected() {
    if (!this.modal) return;
    updateStatus(this.modal, "Connected - Listening", "#10b981");
  }
  /**
   * Update UI for session end
   */
  updateUIForSessionEnd() {
    if (!this.modal) return;
    updateStatus(this.modal, "Ready to chat", "#10b981");
    toggleButtons(this.modal, true);
  }
  /**
   * Update UI for speech start
   */
  updateUIForSpeechStart() {
    if (!this.modal) return;
    updateStatus(this.modal, "Speaking...", "#3b82f6");
  }
  /**
   * Update UI for speech end
   */
  updateUIForSpeechEnd() {
    if (!this.modal) return;
    updateStatus(this.modal, "Listening...", "#10b981");
  }
  /**
   * Update UI for error
   */
  updateUIForError(_error) {
    if (!this.modal) return;
    updateStatus(this.modal, "Connection error", "#ef4444");
    toggleButtons(this.modal, true);
  }
  /**
   * Start voice conversation
   */
  async startConversation() {
    if (!this.vapiClient) {
      console.error("VAPI client not initialized");
      return;
    }
    try {
      await this.vapiClient.startSession();
    } catch (error) {
      console.error("Failed to start conversation:", error);
      this.updateUIForError(error);
    }
  }
  /**
   * Stop voice conversation
   */
  async stopConversation() {
    if (!this.vapiClient) return;
    try {
      await this.vapiClient.stopSession();
    } catch (error) {
      console.error("Failed to stop conversation:", error);
    }
  }
  /**
   * Open the widget modal
   */
  open() {
    if (!this.modal || this.isOpen) return;
    showModal(this.modal);
    this.isOpen = true;
    this.emit("opened");
    if (this.iframeBridge) {
      sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.WIDGET_OPENED, {});
    }
  }
  /**
   * Close the widget modal
   */
  close() {
    if (!this.modal || !this.isOpen) return;
    hideModal(this.modal);
    this.isOpen = false;
    this.emit("closed");
    if (this.iframeBridge) {
      sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.WIDGET_CLOSED, {});
    }
  }
  /**
   * Toggle the widget modal
   */
  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }
  /**
   * Check if widget is open
   */
  isWidgetOpen() {
    return this.isOpen;
  }
  /**
   * Update widget configuration
   */
  updateConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
    if (this.button && this.modal) {
      this.button.remove();
      this.modal.remove();
      this.createElements();
    }
    this.emit("config-updated", this.config);
  }
  /**
   * Get current configuration
   */
  getConfig() {
    return { ...this.config };
  }
  /**
   * Get current session
   */
  getCurrentSession() {
    var _a;
    return ((_a = this.vapiClient) == null ? void 0 : _a.getCurrentSession()) || null;
  }
  /**
   * Check if session is active
   */
  isSessionActive() {
    var _a;
    return ((_a = this.vapiClient) == null ? void 0 : _a.isSessionActive()) || false;
  }
  /**
   * Start speech detection for keyword activation
   */
  startSpeechDetection() {
    if (!this.speechDetector) {
      console.warn("Speech detection not available");
      return false;
    }
    try {
      this.speechDetector.startListening();
      return true;
    } catch (error) {
      console.error("Failed to start speech detection:", error);
      return false;
    }
  }
  /**
   * Stop speech detection
   */
  stopSpeechDetection() {
    if (this.speechDetector) {
      this.speechDetector.stopListening();
    }
  }
  /**
   * Check if speech detection is active
   */
  isSpeechDetectionActive() {
    var _a;
    return ((_a = this.speechDetector) == null ? void 0 : _a.isCurrentlyListening()) || false;
  }
  /**
   * Add event listener
   */
  on(event, callback) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event).push(callback);
  }
  /**
   * Remove event listener
   */
  off(event, callback) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }
  /**
   * Emit event to listeners
   */
  emit(event, ...args) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach((callback) => {
        try {
          callback(...args);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      });
    }
  }
  /**
   * Set call state (called by VAPI SDK)
   */
  setCallState(state) {
    console.log("🎙️ VAPI call state changed:", state);
    this.emit("call-state-changed", state);
    switch (state) {
      case "started":
      case "connecting":
        this.updateUIForSessionStart();
        break;
      case "connected":
        this.updateUIForSessionConnected();
        break;
      case "ended":
      case "disconnected":
        this.updateUIForSessionEnd();
        break;
      default:
        console.log("Unknown call state:", state);
    }
  }
  /**
   * Destroy the widget and cleanup
   */
  destroy() {
    if (this.vapiClient) {
      this.vapiClient.destroy();
    }
    if (this.speechDetector) {
      this.speechDetector.destroy();
      this.speechDetector = null;
    }
    if (this.iframeBridge) {
      this.iframeBridge.destroy();
      this.iframeBridge = null;
    }
    if (this.button) {
      this.button.remove();
      this.button = null;
    }
    if (this.modal) {
      this.modal.remove();
      this.modal = null;
    }
    this.eventListeners.clear();
    this.isOpen = false;
    this.vapiClient = null;
    this.emit("destroyed");
  }
}
function createWidget(options) {
  return new TalkAIWidget(options);
}
function autoInitialize() {
  try {
    console.log("🔍 TalkAI Widget: Starting auto-initialization...");
    const parsed = parseConfig();
    console.log("🔍 TalkAI Widget: Parsed configuration:", parsed);
    console.log("🔍 TalkAI Widget: Config errors:", parsed.errors);
    console.log("🔍 TalkAI Widget: Final config:", parsed.config);
    console.log("🔍 TalkAI Widget: Agent ID found:", parsed.config.agentId);
    if (!parsed.config.agentId) {
      console.log("❌ TalkAI Widget: No agentId detected, skipping auto-initialization");
      console.log("🔍 TalkAI Widget: Available DOM script elements:", document.querySelectorAll("script"));
      console.log("🔍 TalkAI Widget: Scripts with data-agent-id:", document.querySelectorAll("script[data-agent-id]"));
      return null;
    }
    console.log("🚀 TalkAI Widget: Auto-initializing with detected configuration");
    const widget = new TalkAIWidget(parsed.config);
    window.TalkAIWidget = TalkAIWidget;
    window.talkaiWidget = widget;
    window.VAPI_WIDGET = widget;
    console.log("✅ TalkAI Widget initialized successfully!");
    console.log("🔍 TalkAI Widget: Exposed as window.talkaiWidget (instance) and window.TalkAIWidget (class)");
    console.log("🔍 TalkAI Widget: Available methods:", Object.getOwnPropertyNames(Object.getPrototypeOf(widget)));
    console.log("🔍 TalkAI Widget: Testing window.talkaiWidget access:", !!window.talkaiWidget);
    return widget;
  } catch (error) {
    console.error("❌ TalkAI Widget: Auto-initialization failed with error:", error);
    console.error("❌ TalkAI Widget: Error stack:", error instanceof Error ? error.stack : "No stack trace available");
    return null;
  }
}
function init(options) {
  const widget = createWidget(options);
  window.TalkAIWidget = TalkAIWidget;
  window.talkaiWidget = widget;
  window.VAPI_WIDGET = widget;
  return widget;
}
const TalkAIWidgetAPI = {
  /**
   * Create a new widget instance
   */
  create: createWidget,
  /**
   * Initialize widget with options
   */
  init,
  /**
   * Get the current global widget instance
   */
  getInstance() {
    return window.talkaiWidget || null;
  },
  /**
   * Check if widget is available
   */
  isAvailable() {
    return !!window.talkaiWidget;
  },
  /**
   * Destroy the current global widget
   */
  destroy() {
    const widget = window.talkaiWidget;
    if (widget) {
      widget.destroy();
      delete window.TalkAIWidget;
      delete window.talkaiWidget;
      delete window.VAPI_WIDGET;
    }
  }
};
window.TalkAIWidgetAPI = TalkAIWidgetAPI;
if (typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      console.log("TalkAI Widget: DOM loaded, starting auto-initialization");
      setTimeout(() => autoInitialize(), 50);
    });
  } else {
    console.log("TalkAI Widget: DOM already loaded, starting auto-initialization");
    setTimeout(() => autoInitialize(), 50);
  }
}
export {
  TalkAIWidget,
  createWidget,
  TalkAIWidgetAPI as default
};
//# sourceMappingURL=widget.js.map
