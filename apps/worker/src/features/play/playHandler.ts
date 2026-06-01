export interface PlayPayload {
  title?: string;
  episodeName: string;
  url: string;
  direct: boolean;
}

export interface PlayEpisode {
  name: string;
  episodeId: string;
  url: string;
}

const NESTED_MEDIA_PARAM_KEYS = ["url", "vid", "jump", "target", "src", "link", "play"] as const;

function looksLikeDirectMedia(url: string): boolean {
  const mediaUrl = url.split(/[?#]/, 1)[0];
  return /\.(m3u8|mp4)$/i.test(mediaUrl);
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractInlineMediaCandidate(value: string): string | null {
  const decodedValue = safeDecode(value);
  const mediaMatch = decodedValue.match(/https?:\/\/[^\s"'<>]+?\.(?:m3u8|mp4)(?:\?[^"'<>#\s]*)?(?:#[^"'<> \s]*)?/i);
  return mediaMatch?.[0] ?? null;
}

function resolveDirectMediaCandidate(value: string): string | null {
  const decodedValue = safeDecode(value);

  if (looksLikeDirectMedia(decodedValue)) {
    return decodedValue;
  }

  const inlineCandidate = extractInlineMediaCandidate(decodedValue);
  if (inlineCandidate && looksLikeDirectMedia(inlineCandidate)) {
    return inlineCandidate;
  }

  const nestedCandidate = tryExtractDirectMedia(decodedValue);
  if (nestedCandidate && looksLikeDirectMedia(nestedCandidate)) {
    return nestedCandidate;
  }

  return null;
}

function tryExtractDirectMedia(url: string): string | null {
  try {
    const parsed = new URL(url);
    for (const key of NESTED_MEDIA_PARAM_KEYS) {
      const nestedValue = parsed.searchParams.get(key);
      if (nestedValue == null || nestedValue.length === 0) {
        continue;
      }

      const resolvedCandidate = resolveDirectMediaCandidate(nestedValue);
      if (resolvedCandidate) {
        return resolvedCandidate;
      }
    }

    const inlineCandidate = extractInlineMediaCandidate(url);
    if (inlineCandidate && looksLikeDirectMedia(inlineCandidate)) {
      return inlineCandidate;
    }
  } catch {
    const inlineCandidate = extractInlineMediaCandidate(url);
    if (inlineCandidate && looksLikeDirectMedia(inlineCandidate)) {
      return inlineCandidate;
    }
  }

  return null;
}

export function extractDirectMediaFromHtml(html: string): string | null {
  const inlineCandidate = extractInlineMediaCandidate(html);
  if (inlineCandidate && looksLikeDirectMedia(inlineCandidate)) {
    return inlineCandidate;
  }

  const playerDataMatch = html.match(/(?:url|src)\s*[:=]\s*["'](https?:\/\/[^"'<>]+\.(?:m3u8|mp4)(?:\?[^"'<>#\s]*)?)/i);
  if (playerDataMatch?.[1] && looksLikeDirectMedia(playerDataMatch[1])) {
    return playerDataMatch[1];
  }

   const iframeSrcMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
   if (iframeSrcMatch?.[1]) {
     const iframeCandidate = resolveDirectMediaCandidate(iframeSrcMatch[1]);
     if (iframeCandidate && looksLikeDirectMedia(iframeCandidate)) {
       return iframeCandidate;
     }
   }

   const jsonSourceMatch = html.match(/["'](?:url|src|video|playUrl|play_url)["']\s*:\s*["'](https?:\/\/[^"'<>]+)["']/i);
   if (jsonSourceMatch?.[1]) {
     const jsonCandidate = resolveDirectMediaCandidate(jsonSourceMatch[1]);
     if (jsonCandidate && looksLikeDirectMedia(jsonCandidate)) {
       return jsonCandidate;
     }
   }

  return null;
}

export function buildPlayPayload(input: { title?: string; episodeName: string; url: string }): PlayPayload {
  const extracted = tryExtractDirectMedia(input.url);
  const resolvedUrl = extracted ?? input.url;

  return {
    title: input.title,
    episodeName: input.episodeName,
    url: resolvedUrl,
    direct: looksLikeDirectMedia(resolvedUrl),
  };
}

export function resolvePlayPayload(input: {
  title?: string;
  episodeId: string;
  episodes: PlayEpisode[];
}): PlayPayload | null {
  const episode = input.episodes.find((item) => item.episodeId === input.episodeId);

  if (episode == null) {
    return null;
  }

  return buildPlayPayload({
    title: input.title,
    episodeName: episode.name,
    url: episode.url,
  });
}
