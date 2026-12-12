import { cp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const output = resolve(".next/standalone");
await mkdir(resolve(output, ".next/static"), { recursive: true });
await cp(".next/static", resolve(output, ".next/static"), { recursive: true });
await cp("public", resolve(output, "public"), { recursive: true });
