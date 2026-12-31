
"use strict";

const $ = (id) => document.getElementById(id);

let lastPayload = null;
let currentSubmissionId = null;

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

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value ?? "";
}

function showStatus(id, message, isError = false) {
  const el = $(id);
  if (!el) return;

  el.textContent = String(message ?? "");
  el.style.color = isError ? "#dc2626" : "";
}

function addItem(container, value) {
  if (!container) return;

  const li = document.createElement("li");
  li.textContent = String(value ?? "");
  container.appendChild(li);
}

function renderList(id, items, formatter) {
  const el = $(id);
  if (!el) return;

  el.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    addItem(el, "No information available.");
    return;
  }

  items.forEach(item => {
    addItem(el, formatter ? formatter(item) : item);
  });
}

function renderTruthMap(items) {
  const el = $("truthMap");
  if (!el) return;

  el.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    addItem(el, "No verification details available.");
    return;
  }

  items.forEach(item => {
    const li = document.createElement("li");

    const name = document.createElement("strong");
    name.textContent = item.node || "Verification";

    const detail = document.createElement("p");
    detail.textContent =
      `${item.status || "Unknown"} — ${item.note || ""}`;

    li.append(name, detail);
    el.appendChild(li);
  });
}

/* Convert API errors into readable messages.
   Prevents JavaScript from displaying [object Object]. */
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
    return detail.map(item => {
      if (typeof item === "string") return item;

      const field = Array.isArray(item?.loc)
        ? item.loc.join(".")
        : "Input";

      return `${field}: ${item?.msg || JSON.stringify(item)}`;
    }).join("; ");
  }

  if (detail && typeof detail === "object") {
    return Object.entries(detail)
      .map(([key, value]) => {
        const readableValue =
          typeof value === "string"
            ? value
            : JSON.stringify(value);

        return `${key}: ${readableValue}`;
      })
      .join("; ");
  }

  return fallback;
}

function renderAnalysis(data) {
  currentSubmissionId = data.submission_id || null;

  const section = $("resultSection");
  if (section) section.classList.remove("hidden");

  setText(
    "metaLine",
    data.checked_at
      ? `Checked at: ${data.checked_at}`
      : "Analysis completed"
  );

  setText("riskBadge", data.risk_level || "UNVERIFIED");

  setText(
    "scoreText",
    `Heuristic risk score: ${data.heuristic_risk_score ?? "N/A"}/100`
  );

  setText(
    "explanationText",
    data.explanation || "No explanation available."
  );

  setText(
    "scoreDisclaimer",
    data.score_disclaimer ||
      "This is a heuristic score, not a probability or guarantee."
  );

  const critical = $("criticalBox");

  if (critical) {
    critical.replaceChildren();

    const alerts = data.critical_alerts || [];

    if (alerts.length) {
      alerts.forEach(alert => {
        addItem(
          critical,
          `${alert.code || "Alert"}: ${alert.detail || ""}`
        );
      });

      critical.classList.remove("hidden");
    } else {
      critical.classList.add("hidden");
    }
  }

  renderList(
    "warningsList",
    data.warnings,
    item => `${item.signal || "Warning"} — ${item.basis || ""}`
  );

  renderList("positivesList", data.positive_signals);

  renderTruthMap(data.offer_truth_map);

  renderList(
    "manualList",
    data.unverified_manual_checks
  );

  renderList("actionsList", data.next_actions);

  if ($("feedbackForm")) {
    $("feedbackForm").hidden = !currentSubmissionId;
  }

  section?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

/* Common JSON request handler */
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

/* Job offer analysis */
async function analyzeOffer(payload) {
  const button = $("analyzeBtn");

  if (button) button.disabled = true;

  showStatus(
    "statusMsg",
    "Analyzing your job offer..."
  );

  try {
    const data = await postJSON(
      "/api/analyze",
      payload
    );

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
    if (button) button.disabled = false;
  }
}

/* Analyze form */
$("analyzeForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const payload = {
    company_url: $("companyUrl")?.value.trim() || "",
    recruiter_email: $("recruiterEmail")?.value.trim() || "",
    job_text: $("jobText")?.value.trim() || "",
    language: $("lang")?.value || "en",
    consent_accepted: $("consentBox")?.checked === true
  };

  if (
    !payload.job_text &&
    !payload.company_url &&
    !payload.recruiter_email
  ) {
    showStatus(
      "statusMsg",
      "Please enter job details before analyzing.",
      true
    );
    return;
  }

  if (!payload.consent_accepted) {
    showStatus(
      "statusMsg",
      "Please accept the consent checkbox first.",
      true
    );
    return;
  }

  lastPayload = payload;

  await analyzeOffer(payload);
});

/* Retry analysis */
$("retryBtn")?.addEventListener("click", () => {
  if (lastPayload) {
    analyzeOffer(lastPayload);
  }
});

/* Feedback submission */
$("feedbackForm")?.addEventListener("submit", async event => {
  event.preventDefault();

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

  const button = $("fbBtn");

  if (button) button.disabled = true;

  showStatus(
    "fbStatus",
    "Submitting feedback..."
  );

  try {
    const result = await postJSON(
      "/api/feedback",
      payload
    );

    showStatus(
      "fbStatus",
      result.moderation_status
        ? `Feedback submitted successfully. Status: ${result.moderation_status}`
        : "Thank you! Your feedback was submitted for human review."
    );

    $("fbNotes").value = "";

  } catch (error) {
    showStatus(
      "fbStatus",
      error?.message || "Feedback submission failed.",
      true
    );

  } finally {
    if (button) button.disabled = false;
  }
});

/* Moderator review queue */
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

  try {
    const response = await fetch(
      "/api/moderation/queue?status=pending_human_review",
      {
        headers: {
          "X-Moderator-Key": key
        }
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        formatApiError(data, response.status)
      );
    }

    const queue = $("queueList");

    if (queue) {
      queue.replaceChildren();

      (data.items || []).forEach(item => {
        const li = document.createElement("li");

        li.textContent =
          `ID: ${item.id} | ` +
          `Submission: ${item.submission_id} | ` +
          `Outcome: ${item.outcome} | ` +
          `Confidence: ${item.confidence}`;

        queue.appendChild(li);
      });

      if (!data.items?.length) {
        addItem(queue, "No pending feedback items.");
      }
    }

    showStatus(
      "fbStatus",
      `Loaded ${data.count ?? data.items?.length ?? 0} items.`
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

/* Language switching */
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
    const el = $(id);
    if (!el) return;

    if (
      el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA"
    ) {
      return;
    }

    el.textContent = t[key];
  });
}

$("lang")?.addEventListener("change", updateLanguage);

updateLanguage();

console.log("Naukri Suraksha AI frontend initialized.");
ueue.",
      true
    );

  } finally {
    if (button) button.disabled = false;
  }
});

/* Language switching */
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
    const el = $(id);
    if (!el) return;

    if (
      el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA"
    ) {
      return;
    }

    el.textContent = t[key];
  });
}

$("lang")?.addEventListener("change", updateLanguage);

updateLanguage();

console.log("Naukri Suraksha AI frontend initialized.");
