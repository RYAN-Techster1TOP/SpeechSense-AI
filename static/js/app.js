let recordedAudio = null;
let recorder = null;
let chunks = [];
let latestResult = null;
let chartInstance = null;

const $ = (id) => document.getElementById(id);

const mode = $("mode");
const speechPanel = $("speech-panel");
const textPanel = $("text-panel");
const voicePanel = $("voice-panel");
const modeDescription = $("mode-description");

const fileInput = $("file");
const fileDetails = $("file-details");
const recordButton = $("record");
const analyzeButton = $("analyze");
const status = $("status");

const textInput = $("text-input");
const analyzeTextButton = $("analyze-text");
const textStatus = $("text-status");

const voiceText = $("voice-text");
const voiceSelect = $("voice-select");
const voiceRate = $("voice-rate");
const speakButton = $("speak");
const stopSpeakingButton = $("stop-speaking");
const voiceStatus = $("voice-status");

const results = $("results");
const modelInfoButton = $("model-info-btn");
const modelDetails = $("model-details");

const descriptions = {
  speech: "Upload audio or record directly from your microphone.",
  text: "Paste written content for instant sentence-level sentiment analysis.",
  voice: "Generate a spoken preview using voices available in your browser."
};

function clearChart() {
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }
}

function showDefaultResult() {
  clearChart();

  results.innerHTML = `
    <div class="empty">
      Select a workspace and begin your AI analysis.
    </div>
  `;
}

function showVoiceStudioResult(isSpeaking = false) {
  clearChart();

  results.innerHTML = `
    <div class="voice-result-state ${isSpeaking ? "speaking" : ""}">
      <div class="voice-mic">
        <span class="mic-symbol">🎙</span>
        <span class="sound-wave wave-one"></span>
        <span class="sound-wave wave-two"></span>
        <span class="sound-wave wave-three"></span>
      </div>

      <h2>${isSpeaking ? "Voice preview in progress" : "Voice Studio ready"}</h2>

      <p>
        ${
          isSpeaking
            ? "Your selected browser voice is speaking. Change voice, speed, or workspace to stop the preview."
            : "Write text, select a voice and speed, then generate a spoken preview."
        }
      </p>
    </div>
  `;
}

function stopVoicePreview(message = "Voice preview stopped.") {
  speechSynthesis.cancel();

  speakButton.textContent = "▶ Generate voice preview";

  if (message) {
    voiceStatus.textContent = message;
  }

  if (mode.value === "voice") {
    showVoiceStudioResult(false);
  }
}

function setMode(selectedMode) {
  stopVoicePreview("");

  speechPanel.classList.remove("active");
  textPanel.classList.remove("active");
  voicePanel.classList.remove("active");

  $(`${selectedMode}-panel`).classList.add("active");
  modeDescription.textContent = descriptions[selectedMode];

  if (selectedMode === "voice") {
    showVoiceStudioResult(false);
  } else {
    showDefaultResult();
  }
}

mode.addEventListener("change", () => setMode(mode.value));

function formatBytes(bytes) {
  const units = ["Bytes", "KB", "MB", "GB"];
  const index = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, index)).toFixed(2)} ${units[index]}`;
}

function showFileDetails(file, source = "Uploaded file") {
  const tooLarge = file.size > 25 * 1024 * 1024;
  const url = URL.createObjectURL(file);
  const audio = new Audio(url);

  fileDetails.innerHTML = `
    <div class="file-info ${tooLarge ? "file-error" : ""}">
      <strong>${source}</strong>
      <span>📄 ${file.name}</span>
      <span>Size: ${formatBytes(file.size)}</span>
      <span id="duration">Duration: reading metadata...</span>
      ${
        tooLarge
          ? "<span class='warning'>File is above the 25 MB upload limit.</span>"
          : "<span class='success'>Ready for AI analysis</span>"
      }
    </div>
  `;

  audio.onloadedmetadata = () => {
    const minutes = Math.floor(audio.duration / 60);
    const seconds = Math.floor(audio.duration % 60);
    $("duration").textContent = `Duration: ${minutes}m ${seconds}s`;
    URL.revokeObjectURL(url);
  };
}

fileInput.addEventListener("change", () => {
  recordedAudio = null;

  if (fileInput.files[0]) {
    showFileDetails(fileInput.files[0]);
    status.textContent = "Audio file selected. Ready for analysis.";
  }
});

recordButton.addEventListener("click", async () => {
  try {
    if (!recorder) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      recorder = new MediaRecorder(stream);

      recorder.ondataavailable = (event) => chunks.push(event.data);

      recorder.onstop = () => {
        recordedAudio = new File(
          [new Blob(chunks, { type: "audio/webm" })],
          "recording.webm",
          { type: "audio/webm" }
        );

        chunks = [];
        showFileDetails(recordedAudio, "Microphone recording");
        status.textContent = "Recording saved and ready for analysis.";
        recordButton.textContent = "🎙 Record again";

        stream.getTracks().forEach((track) => track.stop());
      };

      recorder.start();
      recordButton.textContent = "■ Stop recording";
      status.textContent = "Recording in progress...";
    } else {
      recorder.stop();
      recorder = null;
    }
  } catch {
    status.textContent = "Microphone permission was not granted.";
  }
});

analyzeButton.addEventListener("click", async () => {
  const audio = recordedAudio || fileInput.files[0];

  if (!audio) {
    status.textContent = "Choose an audio file or record audio first.";
    return;
  }

  if (audio.size > 25 * 1024 * 1024) {
    status.textContent = "This file is larger than the 25 MB upload limit.";
    return;
  }

  const formData = new FormData();
  formData.append("audio", audio);

  analyzeButton.disabled = true;
  analyzeButton.textContent = "Analyzing...";
  status.textContent = "Whisper and sentiment models are analyzing your audio...";

  try {
    const response = await fetch("/analyze", {
      method: "POST",
      body: formData
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.error);

    latestResult = data;
    renderResults(data);
    status.textContent = "Speech analysis complete.";
  } catch (error) {
    status.textContent = error.message || "Analysis failed.";
  } finally {
    analyzeButton.disabled = false;
    analyzeButton.textContent = "Analyze speech →";
  }
});

analyzeTextButton.addEventListener("click", async () => {
  const text = textInput.value.trim();

  if (!text) {
    textStatus.textContent = "Enter text before starting analysis.";
    return;
  }

  analyzeTextButton.disabled = true;
  analyzeTextButton.textContent = "Analyzing...";
  textStatus.textContent = "Analyzing sentence-level sentiment...";

  try {
    const response = await fetch("/analyze-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.error);

    latestResult = data;
    renderResults(data);
    textStatus.textContent = "Text analysis complete.";
  } catch (error) {
    textStatus.textContent = error.message || "Text analysis failed.";
  } finally {
    analyzeTextButton.disabled = false;
    analyzeTextButton.textContent = "Analyze text →";
  }
});

function loadVoices() {
  const voices = speechSynthesis.getVoices();

  voiceSelect.innerHTML = "";

  if (!voices.length) {
    voiceSelect.innerHTML = "<option>No browser voices found</option>";
    return;
  }

  voices.forEach((voice, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = `${voice.name} (${voice.lang})`;
    voiceSelect.appendChild(option);
  });
}

speechSynthesis.onvoiceschanged = loadVoices;
loadVoices();

voiceSelect.addEventListener("change", () => {
  stopVoicePreview("Voice changed. Preview stopped.");
});

voiceRate.addEventListener("change", () => {
  stopVoicePreview("Speaking rate changed. Preview stopped.");
});

voiceText.addEventListener("input", () => {
  if (speechSynthesis.speaking) {
    stopVoicePreview("Text changed. Preview stopped.");
  }
});

speakButton.addEventListener("click", () => {
  const text = voiceText.value.trim();

  if (!text) {
    voiceStatus.textContent = "Enter text to generate a voice preview.";
    return;
  }

  const voices = speechSynthesis.getVoices();

  if (!voices.length) {
    voiceStatus.textContent = "No browser voice is available yet.";
    return;
  }

  speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(text);
  speech.voice = voices[voiceSelect.value] || voices[0];
  speech.rate = Number(voiceRate.value);

  speech.onstart = () => {
    voiceStatus.textContent = "Voice preview is playing...";
    speakButton.textContent = "▶ Playing...";
    showVoiceStudioResult(true);
  };

  speech.onend = () => {
    voiceStatus.textContent = "Voice preview completed.";
    speakButton.textContent = "▶ Generate voice preview";

    if (mode.value === "voice") {
      showVoiceStudioResult(false);
    }
  };

  speech.onerror = () => {
    voiceStatus.textContent = "Voice preview could not be completed.";
    speakButton.textContent = "▶ Generate voice preview";

    if (mode.value === "voice") {
      showVoiceStudioResult(false);
    }
  };

  speechSynthesis.speak(speech);
});

stopSpeakingButton.addEventListener("click", () => {
  stopVoicePreview("Voice preview stopped.");
});

function renderResults(data) {
  const overall = data.overall;

  results.innerHTML = `
    <h2>${data.source} overview</h2>

    <div class="metrics">
      <div class="metric">
        Sentiment
        <b class="${overall.label === "POSITIVE" ? "positive" : "negative"}">
          ${overall.label}
        </b>
      </div>

      <div class="metric">
        Confidence
        <b>${Math.round(overall.score * 100)}%</b>
      </div>

      <div class="metric">
        Words
        <b>${data.word_count}</b>
      </div>

      <div class="metric">
        Language
        <b>${data.language}</b>
      </div>

      <div class="metric">
        Duration
        <b>${data.duration || 0}s</b>
      </div>

      <div class="metric">
        Segments
        <b>${data.sentences.length}</b>
      </div>
    </div>

    <h3>Transcript / submitted text</h3>

    <div class="transcript">
      ${data.transcript || "No speech or text detected."}
    </div>

    <canvas id="chart"></canvas>

    <h3>Sentence sentiment</h3>

    ${
      data.sentences.length
        ? data.sentences.map((item) => `
          <div class="sentence ${item.label === "POSITIVE" ? "positive" : "negative"}">
            ${item.label} (${Math.round(item.score * 100)}%) — ${item.text}
          </div>
        `).join("")
        : "<p>No sentence-level result is available.</p>"
    }

    <button class="primary" id="pdf" type="button">
      Download PDF report
    </button>
  `;

  if (chartInstance) chartInstance.destroy();

  chartInstance = new Chart($("chart"), {
    type: "doughnut",
    data: {
      labels: ["Positive", "Negative"],
      datasets: [{
        data: [data.positive, data.negative]
      }]
    },
    options: {
      plugins: {
        legend: {
          labels: { color: "#dcecff" }
        }
      }
    }
  });

  $("pdf").addEventListener("click", downloadReport);
}

async function downloadReport() {
  try {
    const response = await fetch("/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(latestResult)
    });

    if (!response.ok) throw new Error("Could not generate report.");

    const blob = await response.blob();
    const link = document.createElement("a");

    link.href = URL.createObjectURL(blob);
    link.download = "speechsense-ai-report.pdf";
    link.click();

    URL.revokeObjectURL(link.href);
  } catch {
    alert("Report generation failed.");
  }
}

modelInfoButton.addEventListener("click", () => {
  modelInfoButton.classList.toggle("active");
  modelDetails.classList.toggle("show");
});

document.addEventListener("click", (event) => {
  if (
    !modelInfoButton.contains(event.target) &&
    !modelDetails.contains(event.target)
  ) {
    modelInfoButton.classList.remove("active");
    modelDetails.classList.remove("show");
  }
});