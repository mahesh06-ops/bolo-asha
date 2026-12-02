# Bolo Asha demo video (target: 2 minutes 30 seconds)

## 0:00–0:20 · The need

“ASHA workers make household visits across many languages. Bolo Asha is a small prototype for turning one antenatal conversation into a short, reviewable visit note while keeping the original words.”

## 0:20–0:55 · Start a conversation

Show the New visit screen. Select Kannada. Point out that name and age are optional. Load the fictional sample and say: “This sample is simulated so the demo still works without an API key. A real microphone session depends on browser speech support.”

## 0:55–1:30 · Review the record

Show the original conversation and the concise fields: visit date, pregnancy duration, LMP/EDD, ANC, MCP card, IFA, Td, concerns, action and next visit. Explain that the draft is saved locally and missing information stays blank.

## 1:30–1:55 · Translation mode

If a valid key is configured, check the patient-consent box and click **Translate and prepare notes**. Show the English output and review it. If there is no key, show the explicit **AI key not set** notice and explain that manual entry remains available. Do not use identifiable patient information in the recording.

## 1:55–2:20 · Save and export

Click **Save this visit**, open Visit history, then download Excel. Open the workbook and show Patients, Antenatal visits and Follow-ups.

## 2:20–2:30 · Close

“This prototype runs locally with Docker and needs no secret to open. Translation is optional; every visit remains reviewable before it is saved.”
