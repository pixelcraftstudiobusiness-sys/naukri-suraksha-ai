
"use strict";

/* =========================================================
   NAUKRI SURAKSHA AI — FRONTEND v4
   Bilingual UI | Safer rendering | Better warnings
   Existing FastAPI endpoints and payload structure preserved
========================================================= */

const $ = (id) => document.getElementById(id);

const state = {
  lastPayload: null,
  lastAnalysis: null,
  submissionId: null,
  analyzing: false,
  submittingFeedback: false,
  loadingQueue: false
};

const I18N = {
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
    alerts: "Critical security alerts",
    warnings: "Warnings",
    positives: "Technical signals",
    truthMap: "Offer Truth Map",
    manual: "Manual verification checks",
    actions: "Recommended next actions",
    noInfo: "No information available.",
    noWarnings: "No warning signals returned.",
    noExplanation: "No explanation available.",
    disclaimer: "This is an uncalibrated heuristic score, not a probability of fraud.",
    riskCritical: "Critical risk signals detected. Stop and independently verify this offer.",
    riskHigh: "Several warning signals detected. Verify the employer and recruiter independently.",
    riskMedium: "Some caution signals detected. Complete manual checks before proceeding.",
    riskLow: "Few automated warning signals detected. This does not prove the offer is genuine.",
    riskUnknown: "The offer could not be fully verified. Complete the manual checks.",
    alertCredential: "The message appears to request an OTP, PIN, CVV or banking credentials. Never share these details.",
    alertFee: "An upfront payment or registration fee request was detected. Do not pay before independent verification.",
    warningDomain: "The recruiter email domain differs from the company website domain.",
    warningCredential: "A request for OTP, PIN, CVV or banking credentials was detected.",
    warningFee: "An advance payment or registration fee request was detected.",
    warningFallback: "A security warning was detected.",
    statusVerified: "Verified",
    statusUnverified: "Unverified",
    statusUnavailable: "Unavailable",
    statusMismatch: "Mismatch",
    testDomain: "example.com is a reserved example domain. It does not establish the identity or legitimacy of a real company.",
    retryError: "There is no previous request to retry.",
    consentError: "Please accept the consent checkbox before analysis.",
    inputError: "Please enter job details, a company website, or recruiter email.",
    feedbackWait: "Submitting feedback for human review...",
    feedbackSuccess: "Thank you. Your feedback was submitted.",
    feedbackError: "Feedback submission failed.",
    queueWait: "Loading moderator review queue...",
    noQueue: "No pending feedback items.",
    enterKey: "Enter the moderator key first.",
    analyzeFirst: "Please analyze an offer first.",
    validOutcome: "Please select a valid feedback outcome.",
    queueLoaded: "Review items loaded:",
    requestError: "The request could not be completed.",
    timeUnavailable: "Time unavailable",
    feedbackId: "Feedback ID",
    submission: "Submission",
    outcomeLabel: "Outcome",
    confidenceLabel: "Confidence"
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
    positives: "तकनीकी संकेत",
    truthMap: "प्रस्ताव सत्यापन मानचित्र",
    manual: "मैन्युअल सत्यापन जाँच",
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
    alertFee: "पहले से भुगतान या रजिस्ट्रेशन फीस माँगने का संकेत मिला है। स्वतंत्र पुष्टि से पहले भुगतान न करें।",
    warningDomain: "रिक्रूटर के ईमेल का डोमेन कंपनी की वेबसाइट के डोमेन से अलग है।",
    warningCredential: "OTP, PIN, CVV या बैंकिंग जानकारी माँगने का संकेत मिला है।",
    warningFee: "अग्रिम भुगतान या रजिस्ट्रेशन फीस माँगने का संकेत मिला है।",
    warningFallback: "सुरक्षा संबंधी चेतावनी मिली है।",
    statusVerified: "सत्यापित",
    statusUnverified: "सत्यापित नहीं",
    statusUnavailable: "उपलब्ध नहीं",
    statusMismatch: "मेल नहीं खाता",
    testDomain: "example.com केवल उदाहरण और परीक्षण के लिए reserved domain है। यह किसी वास्तविक कंपनी की पहचान या वैधता प्रमाणित नहीं करता।",
    retryError: "दोबारा जाँच करने के लिए पिछला अनुरोध उपलब्ध नहीं है।",
    consentError: "जाँच से पहले सहमति वाले बॉक्स पर टिक करें।",
    inputError: "कृपया नौकरी का विवरण, कंपनी की वेबसाइट या रिक्रूटर का ईमेल भरें।",
    feedbackWait: "प्रतिक्रिया मानव समीक्षा के लिए भेजी जा रही है...",
    feedbackSuccess: "धन्यवाद। आपकी प्रतिक्रिया भेज दी गई है।",
    feedbackError: "प्रतिक्रिया भेजने में समस्या हुई।",
    queueWait: "मॉडरेटर समीक्षा सूची लोड हो रही है...",
    noQueue: "कोई लंबित प्रतिक्रिया उपलब्ध नहीं है।",
    enterKey: "पहले मॉडरेटर कुंजी दर्ज करें।",
    analyzeFirst: "पहले किसी नौकरी के प्रस्ताव की जाँच करें।",
    validOutcome: "कृपया सही प्रतिक्रिया विकल्प चुनें।",
    queueLoaded: "समीक्षा आइटम लोड हुए:",
    requestError: "अनुरोध पूरा नहीं हो सका।",
    timeUnavailable: "समय उपलब्ध नहीं",
    feedbackId: "प्रतिक्रिया ID",
    submission: "सबमिशन",
    outcomeLabel: "परिणाम",
    confidenceLabel: "विश्वास स्तर"
  }
};

function language() {
  return $("lang")?.value === "hi" ? "hi" : "en";
}

function t(key) {
  return I18N[language()][key] ?? I18N.en[key] ?? key;
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = String(value ?? "");
}

function showStatus(id, message, error = false) {
  const el = $(id);
  if (!el) return;

  el.textContent = String(message ?? "");
  el.style.color = error ? "#dc2626" : "";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
}

function addListItem(container, value) {
  if (!container) return;

  const li = document.createElement("li");
  li.textContent = String(value ?? "");
  container.appendChild(li);
}

function clearElement(id) {
  $(id)?.replaceChildren();
}

function getErrorMessage(data, status) {
  const detail = data?.detail ?? data?.message ?? data?.error;

  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return detail.map(item => {
      const field = Array.isArray(item?.loc)
        ? item.loc.join(".") : "Input";

      return `${field}: ${item?.msg || "Invalid value"}`;
    }).join("; ");
  }

  return `${t("requestError")} (${status})`;
}

async function requestJSON(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(getErrorMessage(data, response.status));
  }

  return data;
}

async function postJSON(url, payload) {
  return requestJSON(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

/* ---------- Translation helpers ---------- */

function translateRisk(level) {
  const key = String(level || "").toLowerCase();

  if (key === "critical") return t("critical");
  if (key === "high") return t("high");
  if (key === "medium") return t("medium");
  if (key === "low") return t("low");

  return t("unavailable");
}

function translateStatus(status) {
  const value = String(status || "").toUpperCase();

  const map = {
    VERIFIED: "statusVerified",
    UNVERIFIED: "statusUnverified",
    UNAVAILABLE: "statusUnavailable",
    MISMATCH: "statusMismatch"
  };

  return map[value] ? t(map[value]) : value;
}

function translateAlert(alert) {
  const code = String(alert?.code || "").toUpperCase();

  if (code === "CREDENTIAL_REQUEST") {
    return t("alertCredential");
  }

  if (code === "ADVANCE_FEE_DEMAND") {
    return t("alertFee");
  }

  return alert?.detail || alert?.code || t("warningFallback");
}

function translateWarning(item) {
  const signal = String(
    item?.signal || item?.code || ""
  ).toUpperCase();

  const basis = String(item?.basis || item?.detail || "");

  if (signal === "CREDENTIAL_REQUEST") {
    return t("warningCredential");
  }

  if (signal === "ADVANCE_FEE_DEMAND") {
    return t("warningFee");
  }

  if (basis.toLowerCase().includes("domain differs")) {
    return t("warningDomain");
  }

  if (basis.toLowerCase().includes("otp") ||
      basis.toLowerCase().includes("upi pin")) {
    return t("warningCredential");
  }

  if (basis.toLowerCase().includes("registration fee") ||
      basis.toLowerCase().includes("advance payment")) {
    return t("warningFee");
  }

  return language() === "hi"
    ? `${signal || "चेतावनी"}: ${basis || t("warningFallback")}`
    : `${signal || "Warning"} — ${basis}`;
}

function translateKnownText(value) {
  const original = String(value ?? "");
  const lower = original.toLowerCase();

  if (language() !== "hi") return original;

  if (lower.includes("example.com")) {
    return t("testDomain");
  }

  if (lower.includes("otp") ||
      lower.includes("upi pin") ||
      lower.includes("cvv") ||
      lower.includes("banking credentials")) {
    return t("alertCredential");
  }

  if (lower.includes("registration fee") ||
      lower.includes("upfront payment") ||
      lower.includes("advance payment")) {
    return t("alertFee");
  }

  if (lower.includes("domain differs")) {
    return t("warningDomain");
  }

  if (lower.includes("never pay") ||
      lower.includes("never share")) {
    return "कभी भी अग्रिम भुगतान न करें और OTP, UPI PIN, CVV या बैंकिंग पासवर्ड साझा न करें।";
  }

  return original;
}

function riskGuidance(level) {
  const key = String(level || "").toLowerCase();

  if (key === "critical") return t("riskCritical");
  if (key === "high") return t("riskHigh");
  if (key === "medium") return t("riskMedium");
  if (key === "low") return t("riskLow");

  return t("riskUnknown");
}

function formatDate(value) {
  if (!value) return t("timeUnavailable");

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat(
    language() === "hi" ? "hi-IN" : "en-IN",
    {
      dateStyle: "medium",
      timeStyle: "medium",
      timeZone: "Asia/Kolkata"
    }
  ).format(date);
}

/* ---------- List rendering ---------- */

function renderList(id, items, formatter, emptyText) {
  const element = $(id);
  if (!element) return;

  element.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    addListItem(element, emptyText || t("noInfo"));
    return;
  }

  items.forEach(item => {
    const value = formatter
      ? formatter(item)
      : translateKnownText(item);

    addListItem(element, value);
  });
}

function renderTruthMap(items) {
  const element = $("truthMap");
  if (!element) return;

  element.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    addListItem(element, t("noInfo"));
    return;
  }

  items.forEach(item => {
    const li = document.createElement("li");

    const heading = document.createElement("strong");
    heading.textContent = translateKnownText(
      item?.node || "Verification check"
    );

    const detail = document.createElement("p");
    const status = translateStatus(item?.status);
    const note = translateKnownText(item?.note || "");

    detail.textContent = note
      ? `${status} — ${note}`
      : status;

    li.append(heading, detail);
    element.appendChild(li);
  });
}

/* ---------- Critical alert rendering ---------- */

function renderCriticalAlerts(alerts) {
  const box = $("criticalBox");
  if (!box) return;

  box.replaceChildren();

  if (!Array.isArray(alerts) || alerts.length === 0) {
    box.classList.add("hidden");
    return;
  }

  const heading = document.createElement("strong");
  heading.textContent = t("alerts");
  box.appendChild(heading);

  alerts.forEach(alert => {
    addListItem(box, translateAlert(alert));
  });

  box.classList.remove("hidden");
}

/* ---------- Warnings ---------- */

function combineWarnings(data) {
  const warnings = Array.isArray(data?.warnings)
    ? [...data.warnings] : [];

  const alerts = Array.isArray(data?.critical_alerts)
    ? data.critical_alerts : [];

  alerts.forEach(alert => {
    const code = String(alert?.code || "").toUpperCase();

    const alreadyExists = warnings.some(item => {
      const existing = String(
        item?.signal || item?.code || ""
      ).toUpperCase();

      return existing === code;
    });

    if (!alreadyExists) {
      warnings.push({
        signal: code,
        basis: alert?.detail || ""
      });
    }
  });

  return warnings;
}

/* ---------- Analysis rendering ---------- */

function renderAnalysis(data, scroll = true) {
  state.lastAnalysis = data;
  state.submissionId = data.submission_id || null;

  const section = $("resultSection");

  if (section) {
    section.hidden = false;
    section.classList.remove("hidden");
  }

  const level = data.risk_level || "UNVERIFIED";
  const score = Number(data.heuristic_risk_score);

  setText(
    "metaLine",
    data.checked_at
      ? `${t("checked")}: ${formatDate(data.checked_at)}`
      : t("completed")
  );

  setText("riskBadge", translateRisk(level));

  setText(
    "scoreText",
    Number.isFinite(score)
      ? `${t("score")}: ${score}/100`
      : `${t("score")}: ${t("unavailable")}`
  );

  setText(
    "explanationText",
    translateKnownText(data.explanation || t("noExplanation"))
  );

  setText(
    "scoreDisclaimer",
    language() === "hi"
      ? t("disclaimer")
      : (data.score_disclaimer || t("disclaimer"))
  );

  renderCriticalAlerts(data.critical_alerts);

  const warnings = combineWarnings(data);

  renderList(
    "warningsList",
    warnings,
    translateWarning,
    t("noWarnings")
  );

  renderList(
    "positivesList",
    data.positive_signals,
    translateKnownText,
    t("noInfo")
  );

  renderTruthMap(data.offer_truth_map);

  renderList(
    "manualList",
    data.unverified_manual_checks,
    translateKnownText,
    t("noInfo")
  );

  renderList(
    "actionsList",
    data.next_actions,
    translateKnownText,
    t("noInfo")
  );

  setText("riskGuidance", riskGuidance(level));

  const feedbackForm = $("feedbackForm");

  if (feedbackForm) {
    feedbackForm.hidden = !state.submissionId;
  }

  if (scroll) {
    section?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}

/* ---------- Form validation ---------- */

function getAnalysisPayload() {
  return {
    company_url: $("companyUrl")?.value.trim() || "",
    recruiter_email: $("recruiterEmail")?.value.trim() || "",
    job_text: $("jobText")?.value.trim() || "",
    language: language(),
    consent_accepted: $("consentBox")?.checked === true
  };
}

function validatePayload(payload) {
  if (
    !payload.company_url &&
    !payload.recruiter_email &&
    !payload.job_text
  ) {
    showStatus("statusMsg", t("inputError"), true);
    return false;
  }

  if (!payload.consent_accepted) {
    showStatus("statusMsg", t("consentError"), true);
    return false;
  }

  return true;
}

/* ---------- Analysis API ---------- */

async function analyzeOffer(payload) {
  if (state.analyzing) return;

  state.analyzing = true;

  const button = $("analyzeBtn");
  if (button) button.disabled = true;

  showStatus("statusMsg", t("analyzing"));

  try {
    const data = await postJSON("/api/analyze", payload);

    if (!data || !data.submission_id) {
      throw new Error(t("requestError"));
    }

    renderAnalysis(data);

    showStatus("statusMsg", t("completed"));

  } catch (error) {
    showStatus(
      "statusMsg",
      error?.message || t("requestError"),
      true
    );
  } finally {
    state.analyzing = false;
    if (button) button.disabled = false;
  }
}

/* ---------- Analysis form ---------- */

$("analyzeForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const payload = getAnalysisPayload();

  if (!validatePayload(payload)) return;

  state.lastPayload = { ...payload };
  state.lastAnalysis = null;
  state.submissionId = null;

  if ($("feedbackForm")) {
    $("feedbackForm").hidden = true;
  }

  if ($("resultSection")) {
    $("resultSection").classList.add("hidden");
    $("resultSection").hidden = true;
  }

  await analyzeOffer(payload);
});

/* ---------- Retry ---------- */

$("retryBtn")?.addEventListener("click", async () => {
  if (!state.lastPayload) {
    showStatus("statusMsg", t("retryError"), true);
    return;
  }

  await analyzeOffer({ ...state.lastPayload });
});

/* ---------- Feedback ---------- */

$("feedbackForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (state.submittingFeedback) return;

  if (!state.submissionId) {
    showStatus("fbStatus", t("analyzeFirst"), true);
    return;
  }

  const payload = {
    submission_id: state.submissionId,
    outcome: $("fbOutcome")?.value || "",
    confidence: $("fbConfidence")?.value || "medium",
    notes: $("fbNotes")?.value.trim() || ""
  };

  const validOutcomes = [
    "confirmed_suspicious",
    "false_alarm",
    "verified_genuine",
    "unknown"
  ];

  if (!validOutcomes.includes(payload.outcome)) {
    showStatus("fbStatus", t("validOutcome"), true);
    return;
  }

  state.submittingFeedback = true;

  const button = $("fbBtn");
  if (button) button.disabled = true;

  showStatus("fbStatus", t("feedbackWait"));

  try {
    const result = await postJSON("/api/feedback", payload);
     const message = result.moderation_status
      ? `${t("feedbackSuccess")} (${result.moderation_status})`
      : t("feedbackSuccess");

    showStatus("fbStatus", message);

    if ($("fbNotes")) {
      $("fbNotes").value = "";
    }

  } catch (error) {
    showStatus(
      "fbStatus",
      error?.message || t("feedbackError"),
      true
    );
  } finally {
    state.submittingFeedback = false;
    if (button) button.disabled = false;
  }
});

/* ---------- Moderator queue ---------- */

$("loadQueueBtn")?.addEventListener("click", async () => {
  if (state.loadingQueue) return;

  const key = $("modKey")?.value.trim() || "";

  if (!key) {
    showStatus("fbStatus", t("enterKey"), true);
    return;
  }

  state.loadingQueue = true;

  const button = $("loadQueueBtn");
  if (button) button.disabled = true;

  showStatus("fbStatus", t("queueWait"));
   try {
    const data = await requestJSON(
      "/api/moderation/queue?status=pending_human_review",
      {
        method: "GET",
        headers: {
          "X-Moderator-Key": key
        }
      }
    );

    const queue = $("queueList");

    if (queue) {
      queue.replaceChildren();

      const items = Array.isArray(data.items)
        ? data.items : [];

      items.forEach(item => {
        const li = document.createElement("li");

        li.textContent = [
          `${t("feedbackId")}: ${item.id || t("unavailable")}`,
          `${t("submission")}: ${item.submission_id || t("unavailable")}`,
          `${t("outcomeLabel")}: ${item.outcome || t("unavailable")}`,
          `${t("confidenceLabel")}: ${item.confidence || t("unavailable")}`
        ].join(" | ");

        queue.appendChild(li);
      });

      if (items.length === 0) {
        addListItem(queue, t("noQueue"));
      }
    }

    const count = data.count ?? data.items?.length ?? 0;

    showStatus("fbStatus", `${t("queueLoaded")} ${count}`);

  } catch (error) {
    showStatus(
      "fbStatus",
      error?.message || t("requestError"),
      true
    );
  } finally {
    state.loadingQueue = false;
    if (button) button.disabled = false;
  }
});

/* ---------- Static interface translation ---------- */

function updateLanguage() {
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
    loadQueueBtn: "queue",
    t_warnings_h: "warnings",
    t_positives_h: "positives",
    t_map_h: "truthMap",
    t_manual_h: "manual",
    t_actions_h: "actions"
  };

  const dictionary = I18N[language()];

  Object.entries(ids).forEach(([id, key]) => {
    const element = $(id);
    if (!element) return;

    element.textContent = dictionary[key];
  });

  if (state.lastAnalysis) {
    renderAnalysis(state.lastAnalysis, false);
  }
}

/* ---------- Initialisation ---------- */
$("lang")?.addEventListener("change", updateLanguage);

document.addEventListener("DOMContentLoaded", () => {
  updateLanguage();

  if ($("feedbackForm")) {
    $("feedbackForm").hidden = true;
  }

  console.log("Naukri Suraksha AI frontend v4 initialized.");
});

if (document.readyState !== "loading") {
  updateLanguage();

  if ($("feedbackForm")) {
    $("feedbackForm").hidden = true;
  }
}
