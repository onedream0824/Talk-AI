const DEFAULT_CONFIG = {
  agentId: "",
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
  const scripts = document.querySelectorAll('script[src*="widget"]');
  for (const script of scripts) {
    const config = {};
    const agentId = script.getAttribute("data-agent") || script.getAttribute("data-agent-id");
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
      return config;
    }
  }
  return null;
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
  const configs = [
    { source: "window", config: getWindowConfig() },
    { source: "query", config: getQueryConfig() },
    { source: "iframe", config: getIframeConfig() },
    { source: "script", config: getScriptConfig() },
    { source: "options", config: options || null }
  ];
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
function logConfigSources(parsed) {
  if (process.env.NODE_ENV === "development") {
    console.group("🔧 TalkAI Widget Configuration");
    console.log("Final config:", parsed.config);
    console.log("Sources:", parsed.sources);
    if (parsed.errors.length > 0) {
      console.warn("Errors:", parsed.errors);
    }
    console.groupEnd();
  }
}
function createWidgetButton(config) {
  const button = document.createElement("button");
  button.id = "talkai-widget-button";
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
  config;
  currentSession = null;
  eventListeners = /* @__PURE__ */ new Map();
  vapiSDK = null;
  vapiAssistant = null;
  vapiSDKSession = null;
  constructor(config) {
    this.config = config;
  }
  /**
   * Initialize VAPI client
   */
  async initialize() {
    try {
      await this.loadVapiSDK();
      this.vapiAssistant = await this.vapiSDK.createAssistant({
        assistantId: this.config.agentId
      });
      console.log("VAPI client initialized successfully");
    } catch (error) {
      console.error("Failed to initialize VAPI client:", error);
      throw error;
    }
  }
  /**
   * Load VAPI SDK from CDN
   */
  async loadVapiSDK() {
    return new Promise((resolve, reject) => {
      if (window.Vapi) {
        this.vapiSDK = window.Vapi;
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = "https://cdn.vapi.ai/web-0.15.3.js";
      script.async = true;
      script.crossOrigin = "anonymous";
      script.onload = () => {
        if (window.Vapi) {
          this.vapiSDK = window.Vapi;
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
  setupVapiSDKEventListeners() {
    if (!this.vapiSDKSession) return;
    this.vapiSDKSession.on("open", () => {
      if (this.currentSession) {
        this.currentSession.status = "connected";
      }
      this.emit("session-started");
    });
    this.vapiSDKSession.on("end", (_data) => {
      this.emit("session-ended");
      if (this.currentSession) {
        this.currentSession.status = "disconnected";
      }
      this.currentSession = null;
      this.vapiSDKSession = null;
    });
    this.vapiSDKSession.on("transcript", (transcript) => {
      this.emit("transcript", transcript);
    });
    this.vapiSDKSession.on("reply", (reply) => {
      this.emit("reply", reply);
    });
    this.vapiSDKSession.on("audio-level", (levels) => {
      this.emit("volume-change", levels);
    });
    this.vapiSDKSession.on("speech-start", () => {
      this.emit("speech-start");
    });
    this.vapiSDKSession.on("speech-end", () => {
      this.emit("speech-end");
    });
    this.vapiSDKSession.on("error", (error) => {
      console.error("VAPI error:", error);
      this.emit("error", error);
    });
    this.vapiSDKSession.on("state", () => {
      this.updateSessionStatus();
    });
  }
  /**
   * Update session status based on VAPI SDK connection state
   */
  updateSessionStatus() {
    if (!this.vapiSDKSession || !this.currentSession) return;
    const connectionState = this.vapiSDKSession.connectionState;
    switch (connectionState) {
      case "connecting":
        this.currentSession.status = "connecting";
        break;
      case "connected":
        this.currentSession.status = "connected";
        break;
      case "reconnecting":
        this.currentSession.status = "connecting";
        break;
      case "ended":
        this.currentSession.status = "disconnected";
        break;
    }
  }
  /**
   * Start a voice session
   */
  async startSession() {
    if (!this.vapiAssistant) {
      throw new Error("VAPI client not initialized");
    }
    if (this.currentSession) {
      throw new Error("Session already active");
    }
    try {
      this.vapiSDKSession = await this.vapiAssistant.start({
        mic: true,
        autoEndSilence: 3e3
        // 3 seconds of silence before auto-hangup
      });
      const session = {
        id: this.vapiSDKSession.id,
        status: "connecting",
        start: this.startCall.bind(this),
        stop: this.stopCall.bind(this),
        on: this.on.bind(this),
        off: this.off.bind(this)
      };
      this.currentSession = session;
      this.setupVapiSDKEventListeners();
      this.updateSessionStatus();
      this.emit("session-connected", session);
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
    if (!this.currentSession || !this.vapiSDKSession) {
      return;
    }
    try {
      this.vapiSDKSession.stop("user_hangup");
      this.currentSession.status = "disconnected";
      this.emit("session-disconnected");
      this.currentSession = null;
      this.vapiSDKSession = null;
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
    return this.vapiSDKSession?.isConnected || this.currentSession?.status === "connected";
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
   * Track analytics events
   */
  trackAnalytics(type, metadata) {
    const event = {
      type,
      timestamp: /* @__PURE__ */ new Date(),
      sessionId: this.currentSession?.id,
      data: {
        agentId: this.config.agentId,
        siteId: this.config.siteId,
        ...metadata
      }
    };
    if (this.config.analyticsUrl) {
      this.sendAnalytics(event);
    }
    this.emit("analytics", event);
  }
  /**
   * Send analytics to server
   */
  async sendAnalytics(event) {
    try {
      await fetch(this.config.analyticsUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(event)
      });
    } catch (error) {
      console.warn("Failed to send analytics:", error);
    }
  }
  /**
   * Destroy the client and cleanup
   */
  destroy() {
    if (this.currentSession) {
      this.stopSession();
    }
    this.eventListeners.clear();
    this.vapiSDK = null;
    this.vapiAssistant = null;
    this.vapiSDKSession = null;
    this.currentSession = null;
  }
}
function createVapiClient(config) {
  return new VapiClient(config);
}
class SpeechDetector {
  recognition = null;
  config;
  isListening = false;
  eventListeners = /* @__PURE__ */ new Map();
  constructor(config = {}) {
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
  config;
  eventListeners = /* @__PURE__ */ new Map();
  pendingMessages = /* @__PURE__ */ new Map();
  messageId = 0;
  isInitialized = false;
  constructor(config = {}) {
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
  config;
  button = null;
  modal = null;
  vapiClient = null;
  speechDetector = null;
  iframeBridge = null;
  isOpen = false;
  eventListeners = /* @__PURE__ */ new Map();
  constructor(options) {
    console.log("TalkAI Widget: Constructor called with options:", options);
    const parsed = parseConfig(options);
    if (parsed.errors.length > 0) {
      console.warn("TalkAI Widget configuration warnings:", parsed.errors);
    }
    this.config = parsed.config;
    console.log("TalkAI Widget: Final config:", this.config);
    logConfigSources(parsed);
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
      enableLogging: process.env.NODE_ENV === "development"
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
      this.updateUIForSessionStart();
      this.emit("session-started");
      if (this.iframeBridge) {
        sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.SESSION_START, {
          sessionId: this.getCurrentSession()?.id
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
    return this.vapiClient?.getCurrentSession() || null;
  }
  /**
   * Check if session is active
   */
  isSessionActive() {
    return this.vapiClient?.isSessionActive() || false;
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
    return this.speechDetector?.isCurrentlyListening() || false;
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
    const parsed = parseConfig();
    console.log("TalkAI Widget: Parsed configuration:", parsed);
    if (!parsed.config.agentId) {
      console.log("TalkAI Widget: No agentId detected, skipping auto-initialization");
      return null;
    }
    console.log("TalkAI Widget: Auto-initializing with detected configuration");
    const widget = new TalkAIWidget(parsed.config);
    window.TalkAIWidget = widget;
    window.VAPI_WIDGET = widget;
    console.log("TalkAI Widget: Successfully exposed globally as window.TalkAIWidget");
    console.log("TalkAI Widget: Available methods:", Object.getOwnPropertyNames(Object.getPrototypeOf(widget)));
    return widget;
  } catch (error) {
    console.error("TalkAI Widget: Auto-initialization failed:", error);
    return null;
  }
}
function init(options) {
  const widget = createWidget(options);
  window.TalkAIWidget = widget;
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
    return window.TalkAIWidget || null;
  },
  /**
   * Check if widget is available
   */
  isAvailable() {
    return !!window.TalkAIWidget;
  },
  /**
   * Destroy the current global widget
   */
  destroy() {
    const widget = window.TalkAIWidget;
    if (widget) {
      widget.destroy();
      delete window.TalkAIWidget;
      delete window.VAPI_WIDGET;
    }
  }
};
window.TalkAIWidgetAPI = TalkAIWidgetAPI;
if (typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      console.log("TalkAI Widget: DOM loaded, starting auto-initialization");
      autoInitialize();
    });
  } else {
    console.log("TalkAI Widget: DOM already loaded, starting auto-initialization");
    autoInitialize();
  }
}
export {
  TalkAIWidget,
  createWidget,
  TalkAIWidgetAPI as default
};
//# sourceMappingURL=widget.js.map
