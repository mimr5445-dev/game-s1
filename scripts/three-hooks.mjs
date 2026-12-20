// Maps bare 'three' to the WebGL1-compatible r149 build for headless-gl.
import { pathToFileURL } from 'node:url';
export async function resolve(specifier, context, next) {
  if (specifier === 'three') return { url: pathToFileURL(process.env.THREE149_PATH).href, shortCircuit: true };
  return next(specifier, context);
}
