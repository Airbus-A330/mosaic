/**
 * @file Signal aggregation logic. This module rolls per-post detector output up
 * into a single per-user signal profile ready for scoring and evaluation.
 */

import { extractAnswers } from './answerExtractor.js';

/**
 * Creates an empty category counter object.
 *
 * @returns {{pet: number, location: number, school: number}} Fresh counter object.
 */
function createCategoryCounter() {
  return { pet: 0, location: 0, school: 0 };
}

/**
 * Creates an empty detection source tracker.
 *
 * @returns {{pet: {keyword: number, regex: number, ner: number, vision: number}, location: {keyword: number, regex: number, ner: number, vision: number}, school: {keyword: number, regex: number, ner: number, vision: number}}} Source tracker.
 */
function createDetectionSourceTracker() {
  return {
    pet: { keyword: 0, regex: 0, ner: 0, vision: 0 },
    location: { keyword: 0, regex: 0, ner: 0, vision: 0 },
    school: { keyword: 0, regex: 0, ner: 0, vision: 0 }
  };
}

/**
 * Finds the most frequent value in an array.
 *
 * @param {string[]} arr - Candidate values.
 * @returns {string|null} Most frequent value or null.
 */
function mostFrequent(arr) {
  if (!arr.length) {
    return null;
  }

  const freq = {};
  for (const item of arr) {
    freq[item] = (freq[item] ?? 0) + 1;
  }

  return Object.entries(freq).sort((left, right) => right[1] - left[1])[0][0];
}

/**
 * Creates grouped post buckets for answer extraction.
 *
 * @returns {{pet: Array<object>, location: Array<object>, school: Array<object>}} Empty buckets.
 */
function createFlaggedPostBuckets() {
  return {
    pet: [],
    location: [],
    school: []
  };
}

/**
 * Aggregates analyzed posts into a per-user summary.
 *
 * @param {{id: string, profile: {name: string}, posts: Array<object>}} user - Normalized user record.
 * @param {Array<{postId: string, text: string, predicted: {pet: boolean, location: boolean, school: boolean}, techniques: {keyword: object, regex: object, ner: object}, llmPetName: string|null}>} analyzedPosts - Per-post detection output.
 * @param {Map<string, object>} [visionResults=new Map()] - CV results keyed by post id.
 * @returns {{userId: string, name: string, signalCounts: object, totalPosts: number, detectionSources: object, extractedAnswers: object, visualAttributes: object, posts: Array<object>}} Aggregated user summary.
 */
export function aggregateSignals(user, analyzedPosts, visionResults = new Map()) {
  const signalCounts = createCategoryCounter();
  const detectionSources = createDetectionSourceTracker();
  const flaggedPostsByCategory = createFlaggedPostBuckets();
  const llmPetNameCandidates = analyzedPosts
    .filter((post) => post.llmPetName !== null)
    .map((post) => post.llmPetName);
  const visionSpeciesCandidates = [];
  const visionSpeciesScores = [];
  const visionBreedCandidates = [];
  const visionColorCandidates = [];
  const visionSchoolCandidates = [];
  const visionLocationCandidates = [];

  for (const analyzedPost of analyzedPosts) {
    for (const category of Object.keys(signalCounts)) {
      if (analyzedPost.predicted[category]) {
        signalCounts[category] += 1;
        flaggedPostsByCategory[category].push({ text: analyzedPost.text });
      }

      if (analyzedPost.techniques.keyword[category]) {
        detectionSources[category].keyword += 1;
      }

      if (analyzedPost.techniques.regex[category]) {
        detectionSources[category].regex += 1;
      }

      if (analyzedPost.techniques.ner[category]) {
        detectionSources[category].ner += 1;
      }
    }
  }

  for (const analyzedPost of analyzedPosts) {
    const visionResult = visionResults.get(analyzedPost.postId) ?? null;
    if (!visionResult) {
      continue;
    }

    if (visionResult.hasPet) {
      detectionSources.pet.vision += 1;
      if (!analyzedPost.predicted.pet) {
        signalCounts.pet += 1;
        flaggedPostsByCategory.pet.push({ text: analyzedPost.text });
        analyzedPost.predicted.pet = true;
      }
      if (visionResult.petSpecies) {
        visionSpeciesCandidates.push(visionResult.petSpecies);
        visionSpeciesScores.push(visionResult.speciesConfidence);
      }
      if (visionResult.petBreed) {
        visionBreedCandidates.push(visionResult.petBreed);
      }
      if (visionResult.colorDescription) {
        visionColorCandidates.push(visionResult.colorDescription);
      }
    }

    if (visionResult.hasSchoolVisual) {
      detectionSources.school.vision += 1;
      if (!analyzedPost.predicted.school) {
        signalCounts.school += 1;
        flaggedPostsByCategory.school.push({ text: analyzedPost.text });
        analyzedPost.predicted.school = true;
      }
      if (visionResult.schoolVisualClue) {
        visionSchoolCandidates.push(visionResult.schoolVisualClue);
      }
    }

    if (visionResult.hasLocationVisual) {
      detectionSources.location.vision += 1;
      if (!analyzedPost.predicted.location) {
        signalCounts.location += 1;
        flaggedPostsByCategory.location.push({ text: analyzedPost.text });
        analyzedPost.predicted.location = true;
      }
      if (visionResult.locationVisualClue) {
        visionLocationCandidates.push(visionResult.locationVisualClue);
      }
    }
  }

  const topSpecies = mostFrequent(visionSpeciesCandidates);
  const topBreed = mostFrequent(visionBreedCandidates);
  const topColor = mostFrequent(visionColorCandidates);
  const avgSpeciesConf = visionSpeciesScores.length > 0
    ? Math.round((visionSpeciesScores.reduce((sum, score) => sum + score, 0) / visionSpeciesScores.length) * 100) / 100
    : 0;
  const visualAttributes = {
    species: topSpecies,
    breed: topBreed,
    colorDescription: topColor,
    speciesConfidence: avgSpeciesConf,
    imagesAnalysed: visionResults.size
  };
  const extractedAnswers = extractAnswers(
    flaggedPostsByCategory,
    llmPetNameCandidates,
    visionSpeciesCandidates,
    visionBreedCandidates,
    visionColorCandidates,
    visionSchoolCandidates,
    visionLocationCandidates
  );

  return {
    userId: user.id,
    name: user.profile?.name ?? user.profile?.fullName ?? 'Unknown User',
    signalCounts,
    totalPosts: user.posts.length,
    detectionSources,
    extractedAnswers,
    visualAttributes,
    posts: analyzedPosts
  };
}
