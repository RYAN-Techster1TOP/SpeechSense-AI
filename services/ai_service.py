import subprocess
import whisper
from transformers import pipeline

# Lazy loaded models
whisper_model = None
sentiment_model = None


def get_whisper():
    global whisper_model

    if whisper_model is None:
        print("Loading Whisper Tiny Model...")
        whisper_model = whisper.load_model("tiny")

    return whisper_model


def get_sentiment():
    global sentiment_model

    if sentiment_model is None:
        print("Loading Sentiment Model...")
        sentiment_model = pipeline(
            "sentiment-analysis",
            model="distilbert-base-uncased-finetuned-sst-2-english"
        )

    return sentiment_model


def split_sentences(text):
    sentences = []

    for sentence in text.replace("!", ".").replace("?", ".").split("."):
        sentence = sentence.strip()

        if sentence:
            sentences.append(sentence)

    return sentences


def analyze_text(text):

    sentiment = get_sentiment()

    sentences = split_sentences(text)

    if not sentences:
        sentences = [text]

    sentence_results = []

    for sentence in sentences:

        prediction = sentiment(sentence[:512])[0]

        sentence_results.append(
            {
                "text": sentence,
                "label": prediction["label"],
                "score": round(float(prediction["score"]), 4),
            }
        )

    overall = sentiment(text[:512])[0]

    positive = sum(
        1 for item in sentence_results if item["label"] == "POSITIVE"
    )

    negative = len(sentence_results) - positive

    return {
        "source": "Text Analysis",
        "transcript": text,
        "language": "English",
        "duration": 0,
        "word_count": len(text.split()),
        "overall": {
            "label": overall["label"],
            "score": round(float(overall["score"]), 4),
        },
        "positive": positive,
        "negative": negative,
        "sentences": sentence_results,
    }


def get_duration(audio_path):
    try:
        command = [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            audio_path,
        ]

        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            check=True,
        )

        return round(float(result.stdout.strip()), 1)

    except Exception:
        return 0


def analyze_audio(audio_path):

    model = get_whisper()

    result = model.transcribe(audio_path)

    transcript = result.get("text", "").strip()

    language = result.get("language", "Unknown")

    duration = get_duration(audio_path)

    if not transcript:

        return {
            "source": "Speech Analysis",
            "transcript": "",
            "language": language,
            "duration": duration,
            "word_count": 0,
            "overall": {
                "label": "NEUTRAL",
                "score": 0,
            },
            "positive": 0,
            "negative": 0,
            "sentences": [],
        }

    text_result = analyze_text(transcript)

    text_result["source"] = "Speech Analysis"
    text_result["language"] = language.upper()
    text_result["duration"] = duration

    return text_result