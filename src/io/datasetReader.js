/**
 * @file Dataset reader and validator for synthetic Fauxbook-style user data.
 * This module loads dataset.json defensively and normalizes missing fields.
 */

import fs from 'fs';
import path from 'path';
import { logger } from './logger.js';

/**
 * Safely normalizes a raw post object.
 *
 * @param {unknown} rawPost - Untrusted post value.
 * @param {number} index - Post index within the user.
 * @returns {{id: string, text: string, imagePrompt: string|null, imageRelativePath: string|null, timestamp: string|null, labels: {pet: boolean, location: boolean, school: boolean}}} Normalized post.
 */
function normalizePost(rawPost, index) {
  const post = rawPost && typeof rawPost === 'object' ? rawPost : {};
  const labels = post.labels && typeof post.labels === 'object' ? post.labels : {};

  return {
    id: typeof post.post_id === 'string'
      ? post.post_id
      : typeof post.id === 'string'
        ? post.id
        : `post_${index + 1}`,
    text: typeof post.text === 'string' ? post.text : '',
    imagePrompt: typeof post.imagePrompt === 'string' ? post.imagePrompt : null,
    imageRelativePath: typeof post.imageRelativePath === 'string' ? post.imageRelativePath : null,
    timestamp: typeof post.timestamp === 'string' ? post.timestamp : null,
    labels: {
      pet: Boolean(labels.pet),
      location: Boolean(labels.location),
      school: Boolean(labels.school)
    }
  };
}

/**
 * Safely normalizes a raw user object.
 *
 * @param {unknown} rawUser - Untrusted user value.
 * @param {number} index - User index in the dataset.
 * @returns {{id: string, profile: Record<string, unknown>, posts: Array<object>}} Normalized user.
 */
function normalizeUser(rawUser, index) {
  const user = rawUser && typeof rawUser === 'object' ? rawUser : {};
  const profile = user.profile && typeof user.profile === 'object' ? user.profile : {};
  const posts = Array.isArray(user.posts) ? user.posts : [];
  const rawName = typeof profile.fullName === 'string'
    ? profile.fullName
    : typeof profile.name === 'string'
      ? profile.name
      : '';
  const normalizedName = rawName.trim();

  return {
    id: typeof user.id === 'string' ? user.id : `user_${index + 1}`,
    profile: {
      fullName: normalizedName || 'Unknown User',
      name: normalizedName || 'Unknown User',
      hometown: typeof profile.hometown === 'string' ? profile.hometown : '',
      highSchool: typeof profile.highSchool === 'string' ? profile.highSchool : '',
      petName: typeof profile.petName === 'string' ? profile.petName : '',
      petSpecies: typeof profile.petSpecies === 'string'
        ? profile.petSpecies
        : typeof profile.visualAnchor?.petSpecies === 'string'
          ? profile.visualAnchor.petSpecies
          : '',
      petAppearance: typeof profile.petAppearance === 'string'
        ? profile.petAppearance
        : typeof profile.visualAnchor?.petAppearance === 'string'
          ? profile.visualAnchor.petAppearance
          : '',
      visualAnchor: profile.visualAnchor && typeof profile.visualAnchor === 'object'
        ? {
            seed: Number.isFinite(profile.visualAnchor.seed) ? profile.visualAnchor.seed : null,
            petSpecies: typeof profile.visualAnchor.petSpecies === 'string' ? profile.visualAnchor.petSpecies : '',
            petAppearance: typeof profile.visualAnchor.petAppearance === 'string' ? profile.visualAnchor.petAppearance : ''
          }
        : null,
      workplace: typeof profile.workplace === 'string' ? profile.workplace : '',
      bio: typeof profile.bio === 'string' ? profile.bio : ''
    },
    posts: posts.map((post, postIndex) => normalizePost(post, postIndex))
  };
}

/**
 * Reads and validates the dataset file.
 *
 * @param {string} datasetPath - Relative or absolute path to dataset.json.
 * @returns {{dataset: Array<object>, resolvedPath: string, totalPosts: number}} Loaded users and metadata.
 * @throws {Error} Thrown when the dataset cannot be read or parsed.
 */
export function readDataset(datasetPath) {
  const resolvedPath = path.resolve(datasetPath);
  logger.info(`Loading dataset from ${datasetPath}`);

  try {
    const fileContents = fs.readFileSync(resolvedPath, 'utf8');
    const parsed = JSON.parse(fileContents);

    if (!Array.isArray(parsed)) {
      throw new Error('Dataset root must be an array of users.');
    }

    const dataset = parsed.map((user, index) => normalizeUser(user, index));
    const totalPosts = dataset.reduce((sum, user) => sum + user.posts.length, 0);

    logger.info(`Loaded ${dataset.length} users, ${totalPosts} posts`);

    return { dataset, resolvedPath, totalPosts };
  } catch (error) {
    logger.error(`Failed to read dataset: ${error.message}`);
    throw new Error(`Could not load dataset from ${resolvedPath}: ${error.message}`);
  }
}
