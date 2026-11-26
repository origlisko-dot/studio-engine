// Exact-byte identity, not a signature or a proof of ownership.
export async function fingerprint(buffer){if(!(buffer instanceof ArrayBuffer))throw Error('Expected binary buffer');const digest=await crypto.subtle.digest('SHA-256',buffer);return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')}
export function requireMatchingAsset(project,loadedHash){if(project.shape!=='imported')return;if(!project.assetHash||!loadedHash||project.assetHash!==loadedHash)throw Error('Load the exact GLB associated with this project (SHA-256 mismatch or missing fingerprint)')}
