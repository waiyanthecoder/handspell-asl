# Handspell | ASL Webcam Detector

Practice American Sign Language (ASL) fingerspelling in your browser. Look up a letter, try its handshape on camera, and test yourself in an eight-round challenge.

**Computer Vision final project · IndomieSatu**  
Htet Wai Yan and Carrol Estevao Lay

## Try Handspell

| Mode | What to do |
| --- | --- |
| Alphabet chart | Select any of the 26 letters to see its handshape. The chart works without a camera. |
| Guided practice | Choose a letter, turn on the optional hand outline, and hold the sign steady. The app advances when the detector repeatedly recognizes the target. |
| Challenge | Start with B and L or try all 24 supported letters. Use a hint, skip a prompt, or play again to improve your score. |

J and Z involve movement. They appear in the chart with motion cues and are excluded from camera exercises.

## Run locally on Windows

You need Python 3.14, a web browser, and a webcam for the camera exercises. Download and extract the repository ZIP or clone the repository. Open PowerShell in the folder containing `app.py` and `requirements.txt`.

### First-time setup

~~~powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
~~~

The trained model is included at `models/best.pt`. You can run Handspell without downloading the dataset or training a model.

### Start the website

~~~powershell
.\.venv\Scripts\python.exe .\app.py
~~~

1. Keep PowerShell open and visit <http://127.0.0.1:8000> on the same computer.
2. Select **Start guided practice**, choose **B**, and click **Start camera**.
3. Allow camera access and hold your whole hand in view. The first prediction may take a few seconds while the model loads.

Select **Stop camera** to end capture. Press **Ctrl+C** in PowerShell to stop the server. For future sessions, run only the start command.

If the camera fails to open, close other apps using it and check your browser's camera permission. If recognition is inconsistent, try even lighting and a plain background.

## How feedback works

The browser sends resized camera frames to a local Flask server. YOLOv8n detects a hand and predicts a letter. Handspell processes frames in memory without saving them.

The detector uses a confidence threshold of 0.50. To advance, the target must be recognized repeatedly over at least 550 milliseconds. The outline is a visual guide. The model cannot verify individual finger positions or judge signing technique.

## Dataset and training

We used the [American Sign Language Letters dataset, Roboflow export v1](https://universe.roboflow.com/duyguj/american-sign-language-letters-vouo0/dataset/1), provided by David Lee and listed as public domain. The dataset preparation script reads the YOLOv8 export from `dataset_raw`, excludes images labeled J or Z, and saves the 24-class dataset to `dataset_static`.

We fine-tuned [Ultralytics YOLOv8n](https://docs.ultralytics.com/models/yolov8/) on 900 training images for 30 epochs on a CPU, using an image size of 320 and a batch size of 8. See the [Ultralytics license page](https://www.ultralytics.com/license) for the upstream licensing terms.

## Model evaluation

| Split | Images | Precision | Recall | mAP50 | mAP50-95 |
|---|---:|---:|---:|---:|---:|
| Validation | 129 | 0.941 | 0.903 | 0.965 | 0.901 |
| Held-out test | 61 | 0.750 | 0.890 | 0.929 | 0.881 |

The held-out test covers 22 letters. E and L were included in a separate webcam check with one signer and two setups. The webcam check produced 8 clear matches in 12 trials, and one trial switched between E and S.

These results describe the original detector evaluation. The webcam trials took place before the web upgrade. The 0.929 test mAP50 is an object detection metric, not a percentage of correct webcam answers. In the webcam trials, K was sometimes read as V, and N was confused with M or missed.

## Illustration credits

Illustrations are adapted from [ASL alphabet by Darren Stone, vectorised by
Marnanel, based on Gallaudet-TT by David Rakowski](https://commons.wikimedia.org/wiki/File:Asl_alphabet_gallaudet.svg).
The original chart was separated into individual handshapes, and its linework
was recolored for the transparent guides.
