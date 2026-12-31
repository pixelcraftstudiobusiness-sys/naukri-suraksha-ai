
"use strict";

/* ==========================================
   NAUKRI SURAKSHA AI — FRONTEND v3
   Bilingual results + Critical alert improvements
   Existing FastAPI API compatibility preserved
========================================== */

const $ = (id) => document.getElementById(id);

let lastPayload = null;
let lastAnalysisData = null;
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
    queue: "Load review queue",
    checked: "Checked at",
    completed: "Analysis completed successfully.",
    analyzing: "Analyzing the offer. Please wait...",
    score: "Heuristic risk score",
    unavailable: "Unavailable",
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
    alerts: "Critical alerts",
    warnings: "Warnings",
    positives: "Positives",
    truthMap: "Offer Truth Map",
    manual: "Manual checks",
    actions: "Next actions",
    noInfo: "No information available.",
    noWarnings: "No warning signals returned.",
    noExplanation: "No explanation available.",
    disclaimer: "Uncalibrated heuristic score, not a calibrated probability of fraud.",
    riskCritical: "Critical risk signals detected. Stop and independently verify this offer.",
    riskHigh: "Several warning signals detected. Verify the employer and recruiter independently.",
    riskMedium: "Some caution signals detected. Complete manual checks before proceeding.",
    riskLow: "Few automated warning signals detected. This does not prove the offer is genuine.",
    riskUnknown: "The offer could not be fully verified. Complete the manual checks.",
    alertCredential: "The message appears to request OTP, PIN, CVV or banking credentials. Never share these details.",
    alertFee: "An upfront payment or registration fee request was detected.",
    warningDomain: "Recruiter email domain differs from the company website domain.",
    warningFallback: "Critical security warning detected.",
    retryError: "There is no previous request to retry.",
    consentError: "Please accept the consent checkbox before analysis.",
    inputError: "Please enter job details, a company website, or recruiter email.",
    feedbackWait: "Submitting feedback for human review...",
    feedbackSuccess: "Thank you. Your feedback was submitted.",
    queueWait: "Loading moderator review queue...",
    noQueue: "No pending feedback items."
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
    queue: "समीक्षा सूची खोलें",
    checked: "जाँच का समय",
    completed: "विश्लेषण सफलतापूर्वक पूरा हुआ।",
    analyzing: "प्रस्ताव की जाँच हो रही है। कृपया प्रतीक्षा करें...",
    score: "अनुमानित जोखिम स्कोर",
    unavailable: "उपलब्ध नहीं",
    critical: "अत्यधिक गंभीर",
    high: "उच्च",
    medium: "मध्यम",
    low: "कम",
    alerts: "गंभीर सुरक्षा चेतावनियाँ",
    warnings: "चेतावनियाँ",
    positives: "सकारात्मक संकेत",
    truthMap: "प्रस्ताव सत्यापन मानचित्र",
    manual: "मैन्युअल जाँच",
    actions: "अगले सुरक्षित कदम",
    noInfo: "कोई जानकारी उपलब्ध नहीं है।",
    noWarnings: "कोई चेतावनी संकेत नहीं मिला।",
    noExplanation: "कोई स्पष्टीकरण उपलब्ध नहीं है।",
    disclaimer: "यह अप्रमाणित अनुमानित स्कोर है, धोखाधड़ी की वास्तविक संभावना नहीं।",
    riskCritical: "गंभीर जोखिम संकेत मिले हैं। रुकें और इस प्रस्ताव की स्वतंत्र रूप से पुष्टि करें।",
    riskHigh: "कई चेतावनी संकेत मिले हैं। कंपनी और रिक्रूटर की स्वतंत्र रूप से जाँच करें।",
    riskMedium: "कुछ सावधानी संकेत मिले हैं। आगे बढ़ने से पहले मैन्युअल जाँच करें।",
    riskLow: "कुछ स्वचालित जोखिम संकेत मिले हैं। इसका अर्थ यह नहीं कि नौकरी सुरक्षित या असली है।",
    riskUnknown: "प्रस्ताव की पूरी पुष्टि नहीं हो सकी। मैन्युअल जाँच पूरी करें।",
    alertCredential: "संदेश में OTP, PIN, CVV या बैंकिंग जानकारी माँगी गई प्रतीत होती है। ये जानकारी कभी साझा न करें।",
    alertFee: "पहले से भुगतान या रजिस्ट्रेशन फीस माँगने का संकेत मिला है।",
    warningDomain: "रिक्रूटर के ईमेल का डोमेन कंपनी की वेबसाइट के डोमेन से अलग है।",
    warningFallback: "गंभीर सुरक्षा चेतावनी मिली है।",
    retryError: "दोबारा जाँच करने के लिए पिछला अनुरोध उपलब्ध नहीं है।",
    consentError: "जाँच से पहले सहमति वाले बॉक्स पर टिक करें।",
    inputError: "कृपया नौकरी का विवरण, कंपनी की वेबसाइट या रिक्रूटर का ईमेल भरें।",
    feedbackWait: "प्रतिक्रिया मानव समीक्षा के लिए भेजी जा रही है...",
    feedbackSuccess: "धन्यवाद। आपकी प्रतिक्रिया भेज दी गई है।",
    queueWait: "मॉडरेटर समीक्षा सूची लोड हो रही है...",
    noQueue: "कोई लंबित प्रतिक्रिया उपलब्ध नहीं है।"
  }
};

function lang() {
  return $("lang")?.value === "hi" ? "hi" : "en";
}

function tr(key) {
  return translations[lang()][key] || translations.en[key] || key;
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = String(value ?? "");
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

function formatApiError(data, status) {
  const detail = data?.detail ?? data?.message ?? data?.error;

  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return detail.map(item => {
      const field = Array.isArray(item?.loc)
        ? item.loc.join(".") : "Input";
      return `${field}: ${item?.msg || "Invalid value"}`;
    }).join("; ");
  }

  return `Request failed (${status})`;
}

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

/* ---------- Translation helpers ---------- */

function riskLabel(level) {
  const value = String(level || "").toLowerCase();

  if (value === "critical") return tr("critical");
  if (value === "high") return tr("high");
  if (value === "medium") return tr("medium");
  if (value === "low") return tr("low");

  return tr("unavailable");
}

function translateAlert(alert) {
  const code = String(alert.code || "").toUpperCase();

  if (code === "CREDENTIAL_REQUEST") {
    return tr("alertCredential");
  }

  if (code === "ADVANCE_FEE_DEMAND") {
    return tr("alertFee");
  }

  return alert.detail || alert.code || tr("warningFallback");
}

function translateStatus(status) {
  const value = String(status || "").toUpperCase();

  const statuses = {
    VERIFIED: "सत्यापित",
    UNVERIFIED: "सत्यापित नहीं",
    UNAVAILABLE: "उपलब्ध नहीं",
    MISMATCH: "मेल नहीं खाता"
  };

  return lang() === "hi"
    ? (statuses[value] || value)
    : value;
}

function getRiskMessage(level) {
  const risk = String(level || "").toLowerCase();

  if (risk === "critical") return tr("riskCritical");
  if (risk === "high") return tr("riskHigh");
  if (risk === "medium") return tr("riskMedium");
  if (risk === "low") return tr("riskLow");

  return tr("riskUnknown");
}

/* ---------- Result lists ---------- */

function renderList(id, items, formatter, emptyMessage) {
  const element = $(id);
  if (!element) return;

  element.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    addItem(element, emptyMessage || tr("noInfo"));
    return;
  }

  items.forEach(item => {
    addItem(element, formatter ? formatter(item) : item);
  });
}

function renderTruthMap(items) {
  const element = $("truthMap");
  if (!element) return;

  element.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    addItem(element, tr("noInfo"));
    return;
  }

  items.forEach(item => {
    const li = document.createElement("li");

    const heading = document.createElement("strong");
    heading.textContent = String(
      item.node || "Verification check"
    );

    const detail = document.createElement("p");
    detail.textContent =
      `${translateStatus(item.status)} — ${item.note || ""}`;

    li.append(heading, detail);
    element.appendChild(li);
  });
}

/* ---------- Render analysis ---------- */

function renderAnalysis(data, shouldScroll = true) {
  lastAnalysisData = data;
  currentSubmissionId = data.submission_id || null;

  const section = $("resultSection");

  if (section) {
    section.classList.remove("hidden");
    section.hidden = false;
  }

  const riskLevel = data.risk_level || "UNVERIFIED";
  const score = Number(data.heuristic_risk_score);

  setText(
    "metaLine",
    data.checked_at
      ? `${tr("checked")}: ${data.checked_at}`
      : tr("completed")
  );

  setText("riskBadge", riskLabel(riskLevel));

  setText(
    "scoreText",
    Number.isFinite(score)
      ? `${tr("score")}: ${score}/100`
      : `${tr("score")}: ${tr("unavailable")}`
  );

  setText(
    "explanationText",
    data.explanation || tr("noExplanation")
  );

  setText(
    "scoreDisclaimer",
    data.score_disclaimer || tr("disclaimer")
  );

  /* Critical alerts */

  const criticalBox = $("criticalBox");

  const alerts = Array.isArray(data.critical_alerts)
    ? data.critical_alerts : [];

  if (criticalBox) {
    criticalBox.replaceChildren();

    if (alerts.length > 0) {
      const heading = document.createElement("strong");
      heading.textContent = tr("alerts");
      criticalBox.appendChild(heading);

      alerts.forEach(alert => {
        addItem(criticalBox, translateAlert(alert));
      });

      criticalBox.classList.remove("hidden");
    } else {
      criticalBox.classList.add("hidden");
    }
  }

  /* Warnings: ensure critical alerts are not hidden */

  const warnings = Array.isArray(data.warnings)
    ? [...data.warnings] : [];

  const warningCodes = warnings.map(item =>
    String(item?.signal || item?.code || "").toUpperCase()
  );

  alerts.forEach(alert => {
    const code = String(alert.code || "").toUpperCase();

    if (!warningCodes.includes(code)) {
      warnings.push({
        signal: code || "Critical alert",
        basis: translateAlert(alert)
      });
    }
  });

  renderList(
    "warningsList",
    warnings,
    item => {
      const signal = item.signal || item.code || "Warning";
      const basis = item.basis || item.detail || "";

      if (lang() === "hi") {
        return `${signal}: ${basis}`;
      }

      return `${signal} — ${basis}`;
    },
    tr("noWarnings")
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

  if (shouldScroll) {
    section?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}

/* ---------- Analyze API ---------- */

async function analyzeOffer(payload) {
  if (isAnalyzing) return;

  isAnalyzing = true;

  const button = $("analyzeBtn");
  if (button) button.disabled = true;

  showStatus("statusMsg", tr("analyzing"));

  try {
    const data = await postJSON("/api/analyze", payload);

    if (!data || !data.submission_id) {
      throw new Error(
        "The server returned an incomplete analysis result."
      );
    }

    renderAnalysis(data);

    showStatus("statusMsg", tr("completed"));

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

/* ---------- Analysis form ---------- */

$("analyzeForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const payload = {
    company_url: $("companyUrl")?.value.trim() || "",
    recruiter_email: $("recruiterEmail")?.value.trim() || "",
    job_text: $("jobText")?.value.trim() || "",
    language: lang(),
    consent_accepted: $("consentBox")?.checked === true
  };

  if (
    !payload.job_text &&
    !payload.company_url &&
    !payload.recruiter_email
  ) {
    showStatus("statusMsg", tr("inputError"), true);
    return;
  }

  if (!payload.consent_accepted) {
    showStatus("statusMsg", tr("consentError"), true);
    return;
  }

  lastPayload = { ...payload };
  currentSubmissionId = null;
  lastAnalysisData = null;

  if ($("feedbackForm")) {
    $("feedbackForm").hidden = true;
  }

  if ($("resultSection")) {
    $("resultSection").classList.add("hidden");
  }

  await analyzeOffer(payload);
});

/* ---------- Retry ---------- */

$("retryBtn")?.addEventListener("click", async () => {
  if (!lastPayload) {
    showStatus("statusMsg", tr("retryError"), true);
    return;
  }

  await analyzeOffer({ ...lastPayload });
});

/* ---------- Feedback ---------- */

$("feedbackForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (isSubmittingFeedback) return;

  if (!currentSubmissionId) {
    showStatus("fbStatus", "Please analyze an offer first.", true);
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
    showStatus("fbStatus", "Please select a valid feedback outcome.", true);
    return;
  }

  isSubmittingFeedback = true;

  const button = $("fbBtn");
  if (button) button.disabled = true;

  showStatus("fbStatus", tr("feedbackWait"));

  try {
    const result = await postJSON("/api/feedback", payload);

    showStatus(
      "fbStatus",
      result.moderation_status
        ? `Feedback submitted. Review status: ${result.moderation_status}`
        : tr("feedbackSuccess")
    );

    if ($("fbNotes")) $("fbNotes").value = "";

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

/* ---------- Moderator queue ---------- */

$("loadQueueBtn")?.addEventListener("click", async () => {
  const key = $("modKey")?.value.trim() || "";

  if (!key) {
    showStatus("fbStatus", "Enter the moderator key first.", true);
    return;
  }

  const button = $("loadQueueBtn");
  if (button) button.disabled = true;

  showStatus("fbStatus", tr("queueWait"));

  try {
    const response = await fetch(
      "/api/moderation/queue?status=pending_human_review",
      {
        method: "GET",
        headers: { "X-Moderator-Key": key }
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(formatApiError(data, response.status));
    }

    const queue = $("queueList");

    if (queue) {
      queue.replaceChildren();

      const items = Array.isArray(data.items) ? data.items : [];

      items.forEach(item => {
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
        addItem(queue, tr("noQueue"));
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
  const language = lang();
  const t = translations[language];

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
    ) return;

    element.textContent = t[key];
  });

  /* Refresh existing analysis in selected language */

  if (lastAnalysisData) {
    renderAnalysis(lastAnalysisData, false);
  }
}

$("lang")?.addEventListener("change", updateLanguage);

/* ---------- Initialisation ---------- */

document.addEventListener("DOMContentLoaded", () => {
  updateLanguage();

  if ($("feedbackForm")) {
    $("feedbackForm").hidden = true;
  }

  console.log("Naukri Suraksha AI frontend v3 initialized.");
});

if (document.readyState !== "loading") {
  updateLanguage();

  if ($("feedbackForm")) {
    $("feedbackForm").hidden = true;
  }
}
