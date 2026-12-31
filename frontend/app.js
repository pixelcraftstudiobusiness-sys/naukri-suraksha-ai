
"use strict";

/* ==========================================
   NAUKRI SURAKSHA AI — FRONTEND v2
   Compatible with the existing FastAPI backend
========================================== */

const $ = (id) => document.getElementById(id);

let lastPayload = null;
let currentSubmissionId = null;
let isAnalyzing = false;
let isSubmittingFeedback = false;

const translations = {
  en: {
    title: "Naukri Suraksha AI",
    tagline: "Understand job-offer risks before you trust them.",
    heading: "Check a job offer",
    url: "Company website URL",
    email: "Recruiter email",
    job: "Job offer / message",
    consent: "I agree to submit this information for analysis.",
    analyze: "Analyze offer",
    retry: "Try again",
    result: "Analysis result",
    feedback: "Help improve this tool",
    outcome: "Your feedback",
    confidence: "Confidence",
    notes: "Additional notes",
    send: "Submit feedback",
    moderator: "Moderator review",
    key: "Moderator key",
    queue: "Load review queue"
  },

  hi: {
    title: "नौकरी सुरक्षा AI",
    tagline: "भरोसा करने से पहले नौकरी के जोखिम समझें।",
    heading: "नौकरी के प्रस्ताव की जाँच करें",
    url: "कंपनी की वेबसाइट",
    email: "रिक्रूटर का ईमेल",
    job: "नौकरी का प्रस्ताव / संदेश",
    consent: "मैं विश्लेषण के लिए यह जानकारी भेजने की सहमति देता हूँ।",
    analyze: "जाँच शुरू करें",
    retry: "दोबारा प्रयास करें",
    result: "जाँच का परिणाम",
    feedback: "इस टूल को बेहतर बनाने में मदद करें",
    outcome: "आपकी प्रतिक्रिया",
    confidence: "विश्वास स्तर",
    notes: "अतिरिक्त जानकारी",
    send: "प्रतिक्रिया भेजें",
    moderator: "मॉडरेटर समीक्षा",
    key: "मॉडरेटर कुंजी",
    queue: "समीक्षा सूची खोलें"
  }
};

/* ---------- Safe UI helpers ---------- */

function setText(id, value) {
  const element = $(id);
  if (element) {
    element.textContent = String(value ?? "");
  }
}

function showStatus(id, message, isError = false) {
  const element = $(id);
  if (!element) return;

  element.textContent = String(message ?? "");
  element.style.color = isError ? "#dc2626" : "";
  element.setAttribute("role", "status");
  element.setAttribute("aria-live", "polite");
}

function addItem(container, value) {
  if (!container) return;

  const item = document.createElement("li");
  item.textContent = String(value ?? "");
  container.appendChild(item);
}

function renderList(id, items, formatter) {
  const element = $(id);
  if (!element) return;

  element.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    addItem(element, "No information available.");
    return;
  }

  items.forEach((item) => {
    addItem(
      element,
      formatter ? formatter(item) : item
    );
  });
}

function formatApiError(data, status) {
  const fallback = `Request failed (${status})`;

  if (!data || typeof data !== "object") {
    return fallback;
  }

  const detail = data.detail ?? data.message ?? data.error;

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    return detail.map((item) => {
      if (typeof item === "string") return item;

      const field = Array.isArray(item?.loc)
        ? item.loc.join(".")
        : "Input";

      return `${field}: ${item?.msg || "Invalid value"}`;
    }).join("; ");
  }

  return fallback;
}

/* ---------- API request helper ---------- */

async function postJSON(url, payload, headers = {}) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(formatApiError(data, response.status));
  }

  return data;
}

/* ---------- Risk presentation ---------- */

function getRiskMessage(level) {
  const risk = String(level || "").toLowerCase();

  if (risk === "critical") {
    return "Critical risk signals detected. Stop and independently verify this offer.";
  }

  if (risk === "high") {
    return "Several warning signals detected. Verify the employer and recruiter independently.";
  }

  if (risk === "medium") {
    return "Some caution signals detected. Complete the manual checks before proceeding.";
  }

  if (risk === "low") {
    return "Few automated warning signals detected. This does not prove the offer is genuine.";
  }

  return "The offer could not be fully verified. Complete the manual checks.";
}

function renderTruthMap(items) {
  const element = $("truthMap");
  if (!element) return;

  element.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    addItem(element, "Verification details are unavailable.");
    return;
  }

  items.forEach((item) => {
    const li = document.createElement("li");

    const heading = document.createElement("strong");
    heading.textContent = String(
      item.node || "Verification check"
    );

    const detail = document.createElement("p");
    detail.textContent =
      `${item.status || "UNVERIFIED"} — ${item.note || ""}`;

    li.append(heading, detail);
    element.appendChild(li);
  });
}

/* ---------- Analysis result ---------- */

function renderAnalysis(data) {
  currentSubmissionId = data.submission_id || null;

  const section = $("resultSection");
  if (section) {
    section.classList.remove("hidden");
    section.hidden = false;
  }

  const riskLevel = data.risk_level || "UNVERIFIED";
  const score = Number(data.heuristic_risk_score);

  setText("metaLine",
    data.checked_at
      ? `Checked at: ${data.checked_at}`
      : "Analysis completed"
  );

  setText("riskBadge", riskLevel);

  setText(
    "scoreText",
    Number.isFinite(score)
      ? `Heuristic risk score: ${score}/100`
      : "Heuristic risk score: unavailable"
  );

  setText("explanationText",
    data.explanation || "No explanation available."
  );

  setText(
    "scoreDisclaimer",
    data.score_disclaimer ||
    "This score is a heuristic indicator, not a probability or guarantee."
  );

  const criticalBox = $("criticalBox");

  if (criticalBox) {
    criticalBox.replaceChildren();

    const alerts = Array.isArray(data.critical_alerts)
      ? data.critical_alerts
      : [];

    if (alerts.length > 0) {
      alerts.forEach((alert) => {
        addItem(
          criticalBox,
          `${alert.code || "Critical alert"}: ${alert.detail || ""}`
        );
      });

      criticalBox.classList.remove("hidden");
    } else {
      criticalBox.classList.add("hidden");
    }
  }

  renderList(
    "warningsList",
    data.warnings,
    (item) =>
      `${item.signal || "Warning"} — ${item.basis || "Automated check"}`
  );

  renderList(
    "positivesList",
    data.positive_signals
  );

  renderTruthMap(data.offer_truth_map);

  renderList(
    "manualList",
    data.unverified_manual_checks
  );

  renderList(
    "actionsList",
    data.next_actions
  );

  setText("riskGuidance", getRiskMessage(riskLevel));

  const feedbackForm = $("feedbackForm");

  if (feedbackForm) {
    feedbackForm.hidden = !currentSubmissionId;
  }

  section?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

/* ---------- Analyze offer ---------- */

async function analyzeOffer(payload) {
  if (isAnalyzing) return;

  isAnalyzing = true;

  const button = $("analyzeBtn");
  if (button) button.disabled = true;

  showStatus(
    "statusMsg",
    "Analyzing the offer. Please wait..."
  );

  try {
    const data = await postJSON(
      "/api/analyze",
      payload
    );

    if (!data || !data.submission_id) {
      throw new Error(
        "The server returned an incomplete analysis result."
      );
    }

    renderAnalysis(data);

    showStatus(
      "statusMsg",
      "Analysis completed successfully."
    );

  } catch (error) {
    showStatus(
      "statusMsg",
      error?.message || "Analysis failed. Please try again.",
      true
    );

  } finally {
    isAnalyzing = false;

    if (button) button.disabled = false;
  }
}

/* ---------- Analyze form ---------- */

$("analyzeForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const payload = {
    company_url: $("companyUrl")?.value.trim() || "",
    recruiter_email: $("recruiterEmail")?.value.trim() || "",
    job_text: $("jobText")?.value.trim() || "",
    language: $("lang")?.value === "hi" ? "hi" : "en",
    consent_accepted: $("consentBox")?.checked === true
  };

  if (
    !payload.job_text &&
    !payload.company_url &&
    !payload.recruiter_email
  ) {
    showStatus(
      "statusMsg",
      "Please enter job details, a company website, or recruiter email.",
      true
    );
    return;
  }

  if (!payload.consent_accepted) {
    showStatus(
      "statusMsg",
      "Please accept the consent checkbox before analysis.",
      true
    );
    return;
  }

  lastPayload = { ...payload };
  currentSubmissionId = null;

  const feedbackForm = $("feedbackForm");
  if (feedbackForm) feedbackForm.hidden = true;

  const resultSection = $("resultSection");
  if (resultSection) {
    resultSection.classList.add("hidden");
  }

  await analyzeOffer(payload);
});

/* ---------- Retry ---------- */

$("retryBtn")?.addEventListener("click", async () => {
  if (!lastPayload) {
    showStatus(
      "statusMsg",
      "There is no previous request to retry.",
      true
    );
    return;
  }

  await analyzeOffer({ ...lastPayload });
});

/* ---------- Feedback submission ---------- */

$("feedbackForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (isSubmittingFeedback) return;

  if (!currentSubmissionId) {
    showStatus(
      "fbStatus",
      "Please analyze an offer first.",
      true
    );
    return;
  }

  const payload = {
    submission_id: currentSubmissionId,
    outcome: $("fbOutcome")?.value || "",
    confidence: $("fbConfidence")?.value || "medium",
    notes: $("fbNotes")?.value.trim() || ""
  };

  const allowedOutcomes = [
    "confirmed_suspicious",
    "false_alarm",
    "verified_genuine",
    "unknown"
  ];

  if (!allowedOutcomes.includes(payload.outcome)) {
    showStatus(
      "fbStatus",
      "Please select a valid feedback outcome.",
      true
    );
    return;
  }

  isSubmittingFeedback = true;

  const button = $("fbBtn");
  if (button) button.disabled = true;

  showStatus(
    "fbStatus",
    "Submitting feedback for human review..."
  );

  try {
    const result = await postJSON(
      "/api/feedback",
      payload
    );

    showStatus(
      "fbStatus",
      result.moderation_status
        ? `Feedback submitted. Review status: ${result.moderation_status}`
        : "Thank you. Your feedback was submitted."
    );

    const notes = $("fbNotes");
    if (notes) notes.value = "";

  } catch (error) {
    showStatus(
      "fbStatus",
      error?.message || "Feedback submission failed.",
      true
    );

  } finally {
    isSubmittingFeedback = false;

    if (button) button.disabled = false;
  }
});

/* ---------- Moderator review queue ---------- */

$("loadQueueBtn")?.addEventListener("click", async () => {
  const key = $("modKey")?.value.trim() || "";

  if (!key) {
    showStatus(
      "fbStatus",
      "Enter the moderator key first.",
      true
    );
    return;
  }

  const button = $("loadQueueBtn");
  if (button) button.disabled = true;

  showStatus(
    "fbStatus",
    "Loading moderator review queue..."
  );

  try {
    const response = await fetch(
      "/api/moderation/queue?status=pending_human_review",
      {
        method: "GET",
        headers: {
          "X-Moderator-Key": key
        }
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(formatApiError(data, response.status));
    }

    const queue = $("queueList");

    if (queue) {
      queue.replaceChildren();

      const items = Array.isArray(data.items)
        ? data.items
        : [];

      items.forEach((item) => {
        const li = document.createElement("li");

        li.textContent = [
          `Feedback ID: ${item.id || "Unavailable"}`,
          `Submission: ${item.submission_id || "Unavailable"}`,
          `Outcome: ${item.outcome || "Unknown"}`,
          `Confidence: ${item.confidence || "Unknown"}`
        ].join(" | ");

        queue.appendChild(li);
      });

      if (items.length === 0) {
        addItem(queue, "No pending feedback items.");
      }
    }

    showStatus(
      "fbStatus",
      `Loaded ${data.count ?? data.items?.length ?? 0} review items.`
    );

  } catch (error) {
    showStatus(
      "fbStatus",
      error?.message || "Could not load review queue.",
      true
    );

  } finally {
    if (button) button.disabled = false;
  }
});

/* ---------- Language switching ---------- */

function updateLanguage() {
  const language = $("lang")?.value || "en";
  const t = translations[language] || translations.en;

  const ids = {
    t_title: "title",
    t_tagline: "tagline",
    t_check_heading: "heading",
    t_url_label: "url",
    t_email_label: "email",
    t_text_label: "job",
    t_consent: "consent",
    analyzeBtn: "analyze",
    retryBtn: "retry",
    t_result_heading: "result",
    t_fb_h: "feedback",
    t_outcome_l: "outcome",
    t_conf_l: "confidence",
    t_notes_l: "notes",
    fbBtn: "send",
    t_mod_h: "moderator",
    t_mod_key_l: "key",
    loadQueueBtn: "queue"
  };

  Object.entries(ids).forEach(([id, key]) => {
    const element = $(id);
    if (!element) return;

    if (
      element.tagName === "INPUT" ||
      element.tagName === "TEXTAREA"
    ) {
      return;
    }

    element.textContent = t[key];
  });
}

$("lang")?.addEventListener("change", updateLanguage);

/* ---------- Initialisation ---------- */

document.addEventListener("DOMContentLoaded", () => {
  updateLanguage();

  const feedbackForm = $("feedbackForm");
  if (feedbackForm) feedbackForm.hidden = true;

  console.log(
    "Naukri Suraksha AI frontend v2 initialized."
  );
});

if (document.readyState !== "loading") {
  updateLanguage();

  const feedbackForm = $("feedbackForm");
  if (feedbackForm) feedbackForm.hidden = true;
}
