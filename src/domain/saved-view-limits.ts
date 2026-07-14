import {
  MAX_SAVED_VIEW_CONFIGURATION_ENCODED_LENGTH,
  type SavedWorkItemViewQuery,
  type SavedWorkItemViewSort,
} from "./types";

export function getSavedViewConfigurationEncodedLength(
  query: SavedWorkItemViewQuery,
  sort: readonly SavedWorkItemViewSort[],
): number {
  return encodeURIComponent(JSON.stringify({ query, sort })).length;
}

export function isSavedViewConfigurationWithinLimit(
  query: SavedWorkItemViewQuery,
  sort: readonly SavedWorkItemViewSort[],
): boolean {
  return (
    getSavedViewConfigurationEncodedLength(query, sort) <=
    MAX_SAVED_VIEW_CONFIGURATION_ENCODED_LENGTH
  );
}
