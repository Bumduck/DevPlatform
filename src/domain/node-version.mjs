/** @param {string} version Node's process.versions.node format, without 'v'. */
export function supportsNode(version) {
  return Number(version.split('.')[0]) >= 22;
}
