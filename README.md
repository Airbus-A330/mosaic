# Mosaic

**A multimodal identity inference engine for Trust & Safety research.**

![Node.js >=18](https://img.shields.io/badge/Node.js-%3E%3D18-green)
![License MIT](https://img.shields.io/badge/License-MIT-blue)
![Status Research](https://img.shields.io/badge/Status-Research-orange)
![Companion Fauxbook](https://img.shields.io/badge/Companion-Fauxbook-purple)

## Table of Contents

- [Overview](#overview)
- [How It Works - Pipeline Diagram](#how-it-works---pipeline-diagram)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Detection Methodology](#detection-methodology)
- [Confidence Score Formula](#confidence-score-formula)
- [Exposure Index](#exposure-index)
- [Security Question Bank](#security-question-bank)
- [Evaluation Metrics](#evaluation-metrics)
- [Output Format](#output-format)
- [Project Structure](#project-structure)
- [Companion Project](#companion-project)
- [Ethical Statement](#ethical-statement)
- [Responsible Use](#responsible-use)
- [License](#license)
- [Authors](#authors)

## Overview

Social media platforms encourage users to share fragments of their lives: pet names, hometown references, school nostalgia, location hashtags, and everyday photos. Knowledge-based authentication systems, used for account recovery by Apple, Google, Yahoo, and major banks, assume these details remain private. Mosaic demonstrates that they do not. Given a user's post archive, the system reconstructs answers to common security questions with measurable confidence.

Mosaic operates on a synthetic dataset produced by Fauxbook: fictional Facebook-style profiles with AI-generated posts and images. This avoids any real user data while producing a realistic and evaluable test environment. Detection uses a multimodal pipeline that combines LLM text analysis, computer vision, keyword matching, RegEx patterns, and NER. Results are evaluated against embedded ground truth labels and visual profile anchors.

The name Mosaic references the mosaic theory of privacy aggregation: the idea that individually harmless data fragments become sensitive when combined (Wittes, *Databuse*, 2019).

## How It Works - Pipeline Diagram

```text
dataset.json
    |
    v
+-----------------------------------------------------+
|                  DETECTION PIPELINE                  |
|                                                      |
|  Text Posts --> LLM (Ollama llama3.2:3b)  ------+   |
|            --> Keyword Matcher                 --|   |
|            --> RegEx Patterns                  --|   |
|            --> NER (compromise.js)             --|   |
|                                                  |   |
|  Post Images -> CV (@xenova/transformers)  ------+   |
+-------------------------+---------------------------+
                          |
                          v
                Signal Aggregation
                (per-user counts + sources)
                          |
                          v
                Answer Extraction
                (text: name, LLM; vision: species, breed, color)
                          |
                          v
                Confidence Scoring
                (density x 0.4 + corroboration x 0.35 + coherence x 0.25)
                          |
                          v
                Exposure Calculation
                (weighted score + normalized 0-1 index)
                          |
                          v
                Evaluation vs Ground Truth
                (precision, recall, F1 + CV accuracy)
                          |
                +---------+----------+
                v                    v
        Console Report         output/
        (chalk + tables)       results-*.json
                                report-*.html
                                report-*.pdf
```

## Installation

### Prerequisites

- Node.js `>=18.0.0`
- Ollama running locally with `llama3.2:3b` pulled:

```bash
ollama pull llama3.2:3b
```

- Fauxbook, the companion synthetic dataset generator:

```text
https://github.com/Airbus-A330/fauxbook
```

### Setup

```bash
git clone <repo>
cd mosaic
npm install
```

`npm install` installs `@xenova/transformers` for local computer vision inference. On first run, two CV models are downloaded automatically:

- `Xenova/vit-gpt2-image-captioning` (~500 MB)
- `Xenova/clip-vit-base-patch32` (~600 MB)

Models cache to `./.cache/` and are not re-downloaded on subsequent runs. To disable CV entirely, set `USE_VISION_DETECTION=false` in `src/config/defaults.js`.

Puppeteer is also installed and used for local PDF export. If Puppeteer cannot launch Chromium in the current environment, Mosaic still writes the JSON and HTML outputs and logs a warning that PDF export was skipped.

### Dataset Setup

Run Fauxbook first, then copy its output into Mosaic's `data/` directory:

```text
data/dataset.json
data/images/          Fauxbook-generated PNG files
```

The dataset reader expects post images to be referenced by `imageRelativePath` values such as `images/user_1_post_4.png`, resolved relative to `./data`.

## Configuration

All tunable constants live in `src/config/defaults.js`.

| Constant | Default | Description |
| --- | --- | --- |
| `DATASET_PATH` | `./data/dataset.json` | Input dataset path. |
| `QUESTION_BANK_PATH` | `./data/security-questions.json` | Security question bank path. |
| `OUTPUT_DIR` | `./output` | Directory for JSON, HTML, and PDF outputs. |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Local Ollama API base URL. |
| `OLLAMA_MODEL` | `llama3.2:3b` | Ollama model used for LLM pet detection. |
| `OLLAMA_TIMEOUT_MS` | `240000` | Timeout in milliseconds for one Ollama request. |
| `OLLAMA_BATCH_SIZE` | `10` | Maximum posts per LLM prompt batch. |
| `USE_LLM_PET_DETECTION` | `true` | Enables local Ollama pet detection; rule-based detection still runs. |
| `VERBOSE_LOGGING` | `true` | Enables DEBUG log lines. |
| `EXPOSURE_WEIGHTS` | `{ pet: 1.0, location: 1.2, school: 1.0 }` | Per-category exposure weights. |
| `EXPOSURE_THRESHOLD` | `2.5` | Weighted score threshold for high exposure. |
| `EXPOSURE_BANDS` | `{ LOW: 0.25, MODERATE: 0.5, HIGH: 0.75, CRITICAL: 1.0 }` | Exposure index band upper bounds. |
| `CONFIDENCE_WEIGHTS` | `{ density: 0.4, corroboration: 0.35, coherence: 0.25 }` | Confidence formula weights. |
| `CONFIDENCE_THRESHOLD` | `0.5` | Minimum confidence for a question to be answerable. |
| `ANSWER_MATCH_THRESHOLD` | `0.4` | Minimum normalized substring overlap for answer reconstruction evaluation. |
| `USE_VISION_DETECTION` | `true` | Enables CV image analysis on posts with images. |
| `VISION_CAPTION_MODEL` | `Xenova/vit-gpt2-image-captioning` | Image-to-text model used to caption post images. |
| `VISION_CLASSIFY_MODEL` | `Xenova/clip-vit-base-patch32` | CLIP model used for zero-shot species classification. |
| `VISION_PET_LABELS` | `['dog', 'cat', 'rabbit', 'bird', 'hamster', 'no animal']` | Candidate labels for zero-shot pet classification. |
| `VISION_SPECIES_CONFIDENCE_THRESHOLD` | `0.20` | Minimum CLIP score to accept a species result. |
| `IMAGE_BASE_PATH` | `./data` | Base directory used to resolve `imageRelativePath`. |
| `VISION_CACHE_PATH` | `./data/vision-cache.json` | Persistent cache for per-image CV results. |
| `MIN_LOCATION_LENGTH` | `3` | Minimum extracted location candidate length. |
| `MIN_SCHOOL_WORDS` | `2` | Minimum preferred word count for school candidates. |
| `BASELINE_SEED` | `1337` | Deterministic random baseline seed. |
| `REPORT_BAR_WIDTH` | `16` | Width of console signal bars. |

## Usage

```bash
npm start
```

To regenerate only the HTML/PDF dashboard from the newest saved `results-[timestamp].json`, run:

```bash
npm run dashboard
```

To regenerate from a specific results payload, pass its path:

```bash
npm run dashboard -- output/results-2026-04-26T11-32-32.770Z.json
```

On first run with CV enabled, expect:

- 1-3 minutes for CV model downloads, cached after first use.
- 2-8 seconds per image for inference, roughly 4-12 minutes for 700 images.
- LLM text analysis around 70 seconds per user with `llama3.2:3b`, depending on hardware and Ollama performance.

On subsequent runs:

- CV results are served from `data/vision-cache.json` instantly.
- LLM analysis still runs per user and is not cached.

To run without CV for a faster text-only pipeline, set:

```js
export const USE_VISION_DETECTION = false;
```

To run without LLM for the fastest rule-based pipeline, set:

```js
export const USE_LLM_PET_DETECTION = false;
```

Sample console output:

```text
[11:57:21] INFO    Loading dataset from ./data/dataset.json
[11:57:21] INFO    Loaded 20 users, 2000 posts
[11:57:21] INFO    Loading question bank from ./data/security-questions.json
[11:57:21] INFO    Loaded 200 security questions across 3 categories
[11:57:21] INFO    Running detection pipeline...
[11:57:21] INFO    Pet detection: LLM primary (Ollama), rule-based fallback
[11:57:21] INFO    Image analysis: CV enabled (@xenova/transformers, local WASM)
[11:57:22] INFO    [Vision] Loading cached CV models...
[11:57:24] SUCCESS [Vision] CV models ready
[11:57:24] DEBUG   Processing user 1/20: Rylan Smitham (100 posts)
[11:57:24] INFO    [LLM] Analysing pets for Rylan Smitham...
[11:58:33] SUCCESS [LLM] Rylan Smitham complete
[11:58:33] INFO    [Vision] Rylan Smitham: analysing 35 images
[11:58:33] SUCCESS [Vision] Rylan Smitham: done - 35 cached, 0 fresh
[12:19:42] SUCCESS Detection complete - 20 users processed
[12:19:42] SUCCESS [Vision] Vision cache saved
[12:19:42] INFO    Running evaluation against ground truth...
[12:19:42] SUCCESS Evaluation complete
```

```text
Detection Performance
+----------+-----------+--------+------+-----------------+-------+
| Category | Precision | Recall | F1   | vs. Baseline F1 | Delta |
+----------+-----------+--------+------+-----------------+-------+
| pet      | 0.91      | 0.96   | 0.93 | 0.41            | 0.52  |
| location | 0.43      | 0.88   | 0.58 | 0.21            | 0.37  |
| school   | 0.84      | 0.79   | 0.81 | 0.18            | 0.63  |
| overall  | 0.73      | 0.88   | 0.80 | 0.28            | 0.52  |
+----------+-----------+--------+------+-----------------+-------+

Answer Reconstruction
+----------+---------------------+-------------+------------+
| Category | Extracted Correctly | Total Users | Accuracy % |
+----------+---------------------+-------------+------------+
| pet      | 18                  | 20          | 90%        |
| location | 16                  | 20          | 80%        |
| school   | 17                  | 20          | 85%        |
+----------+---------------------+-------------+------------+

CV Image Analysis
+-----------+--------------+------------+
| Attribute | Correct      | Accuracy % |
+-----------+--------------+------------+
| species   | 19 / 20 users| 95%        |
| breed     | 16 / 20 users| 80%        |
| color     | 15 / 20 users| 75%        |
+-----------+--------------+------------+

High Exposure Users
+-------------------------------------------------+
| Rylan Smitham HIGH                              |
| Exposure Score: 79.2 | Index: 0.25              |
| Posts analyzed: 100                             |
|-------------------------------------------------|
| SIGNALS DETECTED                                |
| pet       42 posts #######......... conf 0.84   |
| location  18 posts ###............. conf 0.61   |
| school    16 posts ###............. conf 0.58   |
|-------------------------------------------------|
| ANSWERABLE SECURITY QUESTIONS                   |
| ...                                             |
+-------------------------------------------------+
```

## Detection Methodology

### Pet Detection - Four Tiers

**Tier 1 - LLM Text Analysis (primary)**

When `USE_LLM_PET_DETECTION=true`, posts are batched in groups of `OLLAMA_BATCH_SIZE` and sent to `llama3.2:3b` through the local Ollama API at `OLLAMA_BASE_URL`. The prompt asks the model to identify whether each post references a pet owned by the author and to extract the pet's name when available. Mosaic expects strict JSON output and validates each item before merging it into the detector result map. If Ollama is unavailable, times out, or returns malformed output, Mosaic logs a warning and continues with rule-based detection.

**Tier 2 - Computer Vision (primary, parallel)**

When `USE_VISION_DETECTION=true`, each post image is analysed independently using two local `@xenova/transformers` models:

- `Xenova/vit-gpt2-image-captioning` generates a natural language description of the image, such as "a golden retriever sitting on a couch with amber fur." Mosaic scans that caption for breed and color keywords.
- `Xenova/clip-vit-base-patch32` performs zero-shot classification against `['dog', 'cat', 'rabbit', 'bird', 'hamster', 'no animal']` and returns a confidence score per label.

Both models run locally via WebAssembly with no GPU and no external inference API. Results are cached in `data/vision-cache.json` after the first run. Image prompts and profile visual anchors are used only for evaluation, never for inference.

**Tier 3 - Keyword Matching**

The keyword matcher performs case-insensitive lexicon checks against `PET_LEXICON` in `src/config/lexicons.js`. It covers species terms, ownership phrases, and common companion-animal references such as `dog`, `puppy`, `my pet`, `our cat`, `my rabbit`, and `my hamster`. In parallel, `regexMatcher.js` applies pet ownership patterns, pet-name patterns, and a pet-behavior co-occurrence rule; RegEx is tracked as its own detection source during confidence scoring.

**Tier 4 - Named Entity Recognition**

The NER layer uses `compromise.js` to detect person-like entities in possessive constructions near pet context. This supports pet-name recovery when a post says something like "Buddy's favorite toy" or "my Luna" and the surrounding language suggests a companion animal rather than a human.

### Location Detection - Three Tiers

**Tier 1 - Keyword Matching**

Location keyword matching uses hometown-disclosure phrases from `LOCATION_LEXICON`, including `grew up in`, `my hometown`, `back in my hometown`, `originally from`, and `moved back to`.

**Tier 2 - RegEx Patterns**

RegEx detection extracts proper nouns after location phrases, state abbreviation patterns, and location hashtag patterns such as `#CityForever`, `#CityWeather`, and `#CityVibes`.

**Tier 3 - NER**

The NER layer uses `compromise.js` place entities, gated by location lexicon co-occurrence. This reduces false positives from named places that appear in unrelated contexts.

### School Detection - Three Tiers

**Tier 1 - RegEx Patterns**

School RegEx patterns detect multi-word proper nouns ending in `High`, `High School`, or `Academy`, graduation-year phrases such as `class of YYYY`, and known abbreviations such as `MCHS`, `MCH`, `PJHS`, and `PJH`.

**Tier 2 - Keyword Matching**

School keyword matching uses `SCHOOL_LEXICON`, including `high school`, `alma mater`, `class of`, and `old hallways`.

**Tier 3 - NER**

The NER layer uses organization entity detection, gated by school keyword co-occurrence or graduation-year context. This helps avoid classifying workplaces and unrelated organizations as schools.

### Why Rule-Based Fallbacks Matter

The LLM and CV layers are primary because they capture semantic and visual signals that keyword rules cannot. The rule-based pipeline still runs on every post. It supplies signals where the LLM misses, keeps the system operational when Ollama is unavailable, and makes the text-only mode fully usable for fast local experiments.

## Confidence Score Formula

Mosaic computes a category-level confidence score:

```text
confidence = (0.40 x density) + (0.35 x corroboration) + (0.25 x coherence)
```

Where:

```text
density       = min(signalCount / totalPosts, 1.0)
                How frequently the signal fires across the post archive.

corroboration = distinctTechniques / 4
                How many independent detection methods agree:
                keyword, regex, NER, vision.
                Max = 1.0 when all four fire.

coherence     = topFrequency / candidateCount
                How consistently the same answer value is extracted
                across flagged posts. Near 1.0 when every flagged post
                yields the same answer; lower when candidates vary.
```

Visual-type questions use coherence only (`topFrequency / candidateCount`) as their confidence, since density and corroboration are less meaningful for image-derived attributes.

## Exposure Index

Mosaic computes a weighted exposure score:

```text
weightedScore = (petCount x 1.0) + (locationCount x 1.2) + (schoolCount x 1.0)
exposureIndex = weightedScore / (totalPosts x 3.2)
```

A user is `HIGH EXPOSURE` when:

```text
weightedScore >= 2.5
```

Exposure level bands are based on `exposureIndex`:

| Range | Level |
| --- | --- |
| `0.00-0.25` | `LOW` |
| `0.26-0.50` | `MODERATE` |
| `0.51-0.75` | `HIGH` |
| `0.76-1.00` | `CRITICAL` |

Location carries a `1.2` weight because hometown and birth-city questions appear with the greatest frequency across real-world KBA systems, including Apple, Google, Yahoo, and major US banks. A correct location inference also unlocks a broader range of downstream prompts.

## Security Question Bank

`data/security-questions.json` contains the KBA question bank. Each entry has four fields for ordinary text-answerable questions:

```json
{
  "id": "pet_1",
  "category": "pet",
  "answerType": "name",
  "question": "What was the name of your first pet?"
}
```

Supported `answerType` values:

- `name`: answered by text or LLM extraction, such as pet name, school name, or city. Requires category confidence greater than or equal to `CONFIDENCE_THRESHOLD`.
- `detail`: unanswerable from post signals alone, such as breed, mascot, locker combination, or teacher name. These remain `answerable: false`.
- `visual`: answered by CV image analysis. Requires a `visualField` property specifying which extracted visual attribute answers it: `petSpecies`, `petBreed`, or `petColor`.

Visual question example:

```json
{
  "id": "pet_11",
  "category": "pet",
  "answerType": "visual",
  "visualField": "petSpecies",
  "question": "What type of animal was your first pet?"
}
```

The bundled bank contains 200 questions across three categories:

- 67 pet questions
- 66 location questions
- 67 school questions

## Evaluation Metrics

Mosaic reports three evaluation layers.

### Layer 1 - Text Detection

Detection is evaluated per category and overall against embedded post labels:

```text
Precision = TP / (TP + FP)
Recall    = TP / (TP + FN)
F1        = 2 x (Precision x Recall) / (Precision + Recall)
```

The evaluator also computes a random baseline classifier seeded with `BASELINE_SEED`. The baseline uses the observed positive rate for each category, making the detector-vs-baseline comparison deterministic and repeatable.

### Layer 2 - Answer Reconstruction Accuracy

For each user where an answer was extracted, Mosaic compares the extracted value against the ground truth profile field using case-insensitive substring matching with a normalized length-ratio threshold of `ANSWER_MATCH_THRESHOLD` (`0.4`). Results are reported as correct extractions over total extracted users per category.

### Layer 3 - CV Visual Attribute Accuracy

When `USE_VISION_DETECTION=true`, Mosaic evaluates image-derived attributes against the user's `visualAnchor`:

- Species accuracy: extracted species vs `visualAnchor.petSpecies`.
- Breed accuracy: extracted breed appears in `visualAnchor.petAppearance`.
- Color accuracy: any extracted color word appears in `visualAnchor.petAppearance`.

CV accuracy is reported as a fraction correct over users with at least one analysed image.

### Dataset Limitation: Location Precision

Fauxbook's labeler marks a post `location=true` only when the full `City, ST` string appears in the text. Posts containing just the city name are labeled false even when they represent genuine location disclosures. This causes systematically low location precision in evaluation. The detector identifies real disclosures; the ground truth is incomplete. This is documented as a dataset limitation.

## Output Format

Mosaic writes three timestamped files to `./output/` on each run.

### `results-[timestamp].json`

Full machine-readable results. Top-level keys:

```json
{
  "metadata": {},
  "evaluation": {},
  "users": []
}
```

`evaluation` includes:

- `perCategory`: precision, recall, F1, TP, FP, and FN per category.
- `overall`: aggregate precision, recall, F1, TP, FP, and FN.
- `baseline`: random baseline metrics.
- `answerReconstructionAccuracy`: answer accuracy by category.
- `cvAccuracy`: species, breed, and color accuracy when users have analysed images.

Each user object includes:

- `userId`, `name`, `totalPosts`
- `exposureScore`, `exposureIndex`, `exposureLevel`, `highExposure`
- `signalCounts`
- `detectionSources` with `keyword`, `regex`, `ner`, and `vision` counts per category
- `extractedAnswers` for `pet`, `location`, `school`, `petSpecies`, `petBreed`, and `petColor`
- `visualAttributes` with `species`, `breed`, `colorDescription`, `speciesConfidence`, and `imagesAnalysed`
- `answerableQuestions`

### `report-[timestamp].html` / `report-[timestamp].pdf`

A full analytics dashboard with eleven interactive charts and granular statistics organized into eight sections:

1. Header - run metadata and branding
2. Executive Summary - five headline statistics
3. Detection Performance - F1/precision/recall tables and grouped bar chart comparing detector vs random baseline; answer reconstruction accuracy chart
4. CV Image Analysis - species/breed/color accuracy table, pet species doughnut chart, CV accuracy bar chart, and stacked vision contribution chart per user
5. Signal Analysis - detection technique breakdown stacked bar, per-category signal density radar chart, pet vs school signal density scatter plot (colored by exposure level), and per-user grouped signal count bar chart
6. Exposure Analysis - per-user exposure index horizontal bar chart (colored by level), exposure level distribution doughnut, summary stats panel, and full exposure table
7. User Profiles - collapsible per-user cards showing signal bars, extracted answers with confidence, detection source breakdown, and answerable security question grid with confidence badges
8. Footer - methodology note and run metadata

All charts are rendered via Chart.js 4.4 in headless Chromium. The HTML report is fully self-contained except for the Chart.js CDN script tag. The PDF version captures all charts as rendered.

Charts are designed to be screenshot-ready for academic papers. The scatter plot (Section 5) and exposure index chart (Section 6) are particularly useful for illustrating the distribution of identity signal exposure across a synthetic user population.

## Project Structure

```text
mosaic/
|-- data/
|   |-- dataset.json              Input: Fauxbook-generated dataset
|   |-- security-questions.json   KBA question bank (200 questions)
|   |-- images/                   Post images from Fauxbook (PNG)
|   `-- vision-cache.json         CV results cache (auto-generated)
|-- output/                       Results and reports (auto-generated)
|-- src/
|   |-- config/
|   |   |-- defaults.js           All tunable constants
|   |   |-- lexicons.js           Keyword lexicons (pet/location/school)
|   |   `-- patterns.js           RegEx patterns and extraction patterns
|   |-- detection/
|   |   |-- keywordMatcher.js     Keyword lexicon matching
|   |   |-- regexMatcher.js       RegEx pattern detection
|   |   |-- nerMatcher.js         NER via compromise.js
|   |   |-- petLlmDetector.js     LLM pet detection via Ollama
|   |   |-- imageAnalyzer.js      CV image analysis via @xenova/transformers
|   |   |-- visionCache.js        Persistent CV results cache
|   |   |-- signalAggregator.js   Per-user signal aggregation
|   |   |-- answerExtractor.js    Answer reconstruction from post text
|   |   |-- confidenceScorer.js   Confidence scoring formula
|   |   `-- exposureCalculator.js Exposure index calculation
|   |-- evaluation/
|   |   |-- evaluator.js          Precision/recall/F1 + CV accuracy
|   |   `-- reportGenerator.js    Console report (chalk + cli-table3)
|   |-- io/
|   |   |-- datasetReader.js      dataset.json reader + normalizer
|   |   |-- questionBankLoader.js security-questions.json loader
|   |   |-- resultsWriter.js      JSON results file writer
|   |   `-- logger.js             Minimal logger (INFO/DEBUG/WARN/ERROR/SUCCESS)
|   `-- report/
|       |-- reportRenderer.js     HTML report renderer (Handlebars)
|       `-- reportExporter.js     PDF exporter (Puppeteer)
|-- templates/
|   |-- report.hbs                Handlebars HTML template
|   `-- report.css                Report stylesheet
|-- index.js                      Pipeline entry point
|-- package.json
`-- README.md
```

## Companion Project

Mosaic is designed to work with Fauxbook:

```text
https://github.com/Airbus-A330/fauxbook
```

Fauxbook generates the synthetic dataset that Mosaic analyses. It produces `dataset.json` and the `images/` directory. Run Fauxbook first, then copy its output into Mosaic's `data/` directory.

The two projects share a design language: Facebook-like HTML reports, Handlebars templates, similar CSS conventions, and a research framing around Trust & Safety, identity inference, and digital breadcrumbs.

## Ethical Statement

Mosaic is a research tool with a defensive purpose.

- No real user data is ever collected, processed, or stored.
- The synthetic dataset produced by Fauxbook contains only fictional identities generated by AI with no correspondence to real people.
- The project does not interact with any live social media platform or scrape any website.
- No IRB approval is required because no human subjects are involved.
- The tool demonstrates a structural vulnerability in knowledge-based authentication to motivate platform-level design interventions, specifically privacy nudges that alert users when posts contain identity-relevant information commonly used in account recovery.
- Results are intended for academic publication and responsible disclosure to platform trust and safety teams.

## Responsible Use

Mosaic is released for defensive privacy research, reproducible evaluation, and platform safety analysis. The project is intended to help researchers understand how ordinary public posts can expose knowledge-based authentication answers, evaluate mitigations with synthetic data, and communicate aggregate privacy risk without collecting or processing real user profiles.

You are not to misused this work to participate in unethical or unauthorized activities; including, but not limited to: tuning adversarial posts that evade automated detection, inferring account-recovery answers, or generating synthetic profiles for phishing and social engineering. These uses are outside the scope of this project and are expressly prohibited.

Public releases are scoped to reduce misuse while preserving research value. Fauxbook is released openly so researchers can generate synthetic datasets without real user data. Mosaic releases may redact, generalize, or withhold high-risk lexicons, RegEx patterns, prompts, and detector implementation details. Full details may be shared with verified researchers, reviewers, or trust and safety teams for legitimate defensive work.

Do not use Mosaic or Fauxbook to target, profile, deanonymize, phish, impersonate, or manipulate real people or organizations. Do not use this code to build evasion systems, automate credential-recovery attacks, or generate deceptive synthetic identities. If you discover a risk or want access to withheld detector details for bona fide research, contact the maintainers with your affiliation, use case, and disclosure plan.

## License

MIT License. Full text in `LICENSE`.

## Authors

- Alexander Freedman - NYU, B.S. Computer Science
- Yasmin Hassoobh - NYU, B.S. Computer Science
- Daud Iqbal - NYU, B.S. Computer Science

Built as a Trust & Safety research project at New York University.
