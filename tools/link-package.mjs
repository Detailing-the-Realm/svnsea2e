// SPDX-FileCopyrightText: 2021 Johannes Loher
//
// SPDX-License-Identifier: MIT

import fs from "node:fs";
import path from "node:path";

import { destinationDirectory, distDirectory, foundryconfigFile, name } from "./consts.mjs";

/**
 * Get the data path of Foundry VTT based on what is configured in the {@link foundryconfigFile}.
 */
function getDataPath() {
  const config = JSON.parse(fs.readFileSync(foundryconfigFile, "utf8"));

  if (config?.dataPath) {
    if (!fs.existsSync(path.resolve(config.dataPath))) {
      throw new Error("User data path invalid, no Data directory found");
    }
    return path.resolve(config.dataPath);
  } else {
    throw new Error(`No user data path defined in ${foundryconfigFile}`);
  }
}

/**
 * Link the built package to the user data folder.
 * @param {boolean} clean Whether to remove the link instead of creating it
 */
function linkPackage(clean) {
  if (!fs.existsSync(path.resolve("dist", "system.json"))) {
    throw new Error("Could not find system.json");
  }

  const linkDirectory = path.resolve(getDataPath(), "Data", destinationDirectory, name);

  if (clean) {
    console.log(`Removing link to built package at ${linkDirectory}.`);
    fs.rmSync(linkDirectory, { recursive: true, force: true });
  } else if (!fs.existsSync(linkDirectory)) {
    console.log(`Linking built package to ${linkDirectory}.`);
    fs.mkdirSync(path.resolve(linkDirectory, ".."), { recursive: true });
    // A junction works on Windows without admin rights; other systems ignore the type.
    fs.symlinkSync(path.resolve(".", distDirectory), linkDirectory, "junction");
  }
}

const clean = process.argv.includes("--clean") || process.argv.includes("-c");
linkPackage(clean);
