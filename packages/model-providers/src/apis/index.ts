import type { ApiId, Model } from "../lib/model"
import type { Adapter } from "./api"
import { arkAudio } from "./ark-audio"
import { arkImages } from "./ark-images"
import { geminiAudio } from "./gemini-audio"
import { geminiDecision } from "./gemini-decision"
import { geminiImage } from "./gemini-image"
import { midjourney } from "./midjourney"
import { openaiImages } from "./openai-images"
import { sunoMusic } from "./suno-music"
import { arkVideo } from "./video/ark"
import { happywanVideo } from "./video/happywan"
import { klingVideo } from "./video/kling"
import { minimaxVideo } from "./video/minimax"

const ADAPTERS: Record<ApiId, Adapter> = {
  "ark-audio": arkAudio,
  "ark-images": arkImages,
  "ark-video": arkVideo,
  "openai-images": openaiImages,
  "gemini-audio": geminiAudio,
  "gemini-decision": geminiDecision,
  "gemini-image": geminiImage,
  "happywan-video": happywanVideo,
  "kling-video": klingVideo,
  midjourney,
  "minimax-video": minimaxVideo,
  "suno-music": sunoMusic,
}

export const apiOf = (model: Model): Adapter => ADAPTERS[model.api]

export type { Adapter, Body, HttpCall } from "./api"
