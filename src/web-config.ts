import { z } from "zod";

const field = z.string().trim().min(1);
const schema = z.strictObject({
  apiKey: field,
  authDomain: field,
  projectId: field,
  appId: field,
});

export async function webConfig(
  env: Record<string, string | undefined>,
  readFile: () => Promise<unknown>,
) {
  const source = Object.values(env).some(Boolean) ? env : await readFile();
  const config = schema.safeParse(source);
  if (!config.success) throw Error("config");
  return config.data;
}
