"""Run the ASL practice website on a local machine."""

from io import BytesIO
from pathlib import Path
from threading import Lock

from flask import Flask, jsonify, render_template, request
from PIL import Image
from PIL.JpegImagePlugin import JpegImageFile

ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / "models" / "best.pt"
CONFIDENCE = 0.50
MAX_FRAME_BYTES = 350_000
MAX_FRAME_SIDE = 640


class SignDetector:
    """Load the desktop app's checkpoint once and serialize CPU inference."""

    def __init__(self, checkpoint):
        self.checkpoint = checkpoint
        self.model = None
        self.lock = Lock()

    def __call__(self, image):
        if not self.checkpoint.is_file():
            raise FileNotFoundError(self.checkpoint)

        import numpy as np
        from ultralytics import YOLO

        frame = np.ascontiguousarray(np.asarray(image.convert("RGB"))[:, :, ::-1])
        with self.lock:
            if self.model is None:
                self.model = YOLO(str(self.checkpoint))
            result = self.model.predict(
                frame, imgsz=320, conf=CONFIDENCE, device="cpu", verbose=False
            )[0]
            boxes = result.boxes
            if boxes is None or len(boxes) == 0:
                return None
            index = int(boxes.conf.argmax().item())
            letter = str(result.names[int(boxes.cls[index].item())]).upper()
            return {
                "letter": letter,
                "confidence": float(boxes.conf[index].item()),
                "box": [max(0.0, min(1.0, value)) for value in boxes.xyxyn[index].tolist()],
            }


def create_app(detector=None):
    app = Flask(
        __name__,
        template_folder=str(ROOT / "web" / "templates"),
        static_folder=str(ROOT / "web" / "static"),
    )
    app.config["MAX_CONTENT_LENGTH"] = MAX_FRAME_BYTES
    detector = detector if detector is not None else SignDetector(MODEL_PATH)

    @app.get("/")
    def home():
        return render_template("index.html")

    @app.errorhandler(413)
    def frame_too_large(_error):
        return jsonify(error="The frame is too large."), 413

    @app.post("/api/predict")
    def predict():
        if request.mimetype != "image/jpeg":
            return jsonify(error="Send a JPEG camera frame."), 415
        try:
            with JpegImageFile(BytesIO(request.get_data(cache=False))) as incoming:
                if max(incoming.size) > MAX_FRAME_SIDE:
                    return jsonify(error="The frame dimensions are too large."), 413
                image = incoming.copy()
        except Image.DecompressionBombError:
            return jsonify(error="The frame dimensions are too large."), 413
        except (OSError, SyntaxError, ValueError):
            return jsonify(error="The camera frame could not be read."), 400
        try:
            prediction = detector(image)
        except FileNotFoundError:
            return jsonify(error="Place the trained checkpoint at models/best.pt."), 503
        except Exception:
            app.logger.exception("ASL inference failed")
            return jsonify(error="The detector could not process the frame. Check the server terminal."), 503

        response = jsonify(prediction=prediction)
        response.headers["Cache-Control"] = "no-store"
        return response

    return app


if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=8000)
