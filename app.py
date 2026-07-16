import os
from flask import Flask, render_template, request, jsonify, send_file
from werkzeug.utils import secure_filename

from services.ai_service import analyze_audio, analyze_text
from services.report_service import create_pdf

BASE_DIR = os.path.abspath(os.path.dirname(__file__))

app = Flask(__name__)

app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024

UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
REPORT_FOLDER = os.path.join(BASE_DIR, "reports")

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(REPORT_FOLDER, exist_ok=True)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/analyze", methods=["POST"])
def analyze_speech():
    if "audio" not in request.files:
        return jsonify({"error": "Please upload or record an audio file."}), 400

    audio = request.files["audio"]

    if not audio or not audio.filename:
        return jsonify({"error": "No audio file was selected."}), 400

    safe_name = secure_filename(audio.filename)

    if not safe_name:
        safe_name = "uploaded_audio.webm"

    file_path = os.path.join(UPLOAD_FOLDER, safe_name)
    audio.save(file_path)

    try:
        result = analyze_audio(file_path)
        return jsonify(result)

    except Exception as error:
        return jsonify({
            "error": f"Analysis failed: {str(error)}"
        }), 500

    finally:
        if os.path.exists(file_path):
            os.remove(file_path)


@app.route("/analyze-text", methods=["POST"])
def analyze_written_text():
    data = request.get_json(silent=True) or {}
    text = data.get("text", "").strip()

    if not text:
        return jsonify({"error": "Please enter text to analyze."}), 400

    try:
        result = analyze_text(text)
        return jsonify(result)

    except Exception as error:
        return jsonify({
            "error": f"Text analysis failed: {str(error)}"
        }), 500


@app.route("/report", methods=["POST"])
def report():
    data = request.get_json(silent=True) or {}

    if not data:
        return jsonify({"error": "No analysis result was provided."}), 400

    try:
        report_path = create_pdf(data)

        return send_file(
            report_path,
            as_attachment=True,
            download_name="speechsense-ai-report.pdf",
            mimetype="application/pdf"
        )

    except Exception as error:
        return jsonify({
            "error": f"Report generation failed: {str(error)}"
        }), 500


@app.errorhandler(413)
def file_too_large(error):
    return jsonify({
        "error": "File is too large. Maximum allowed size is 25 MB."
    }), 413


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 10000))

    app.run(
        host="0.0.0.0",
        port=port,
        debug=False
    )