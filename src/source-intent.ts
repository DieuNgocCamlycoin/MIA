// Sources stay internal during ordinary chat, like Muse and ChatGPT.
// They are shown only when the user asks for a source, citation or
// verification, or when the work itself is research / Urantia study where
// a verifiable source is part of the requested result.
export function wantsSources(question: string, task = 0): boolean {
	if (task === 1) return true;
	if (/\b\d{1,3}:\d+\.\d+\b/.test(question)) return true;
	const q = question
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/đ/g, "d");
	if (/\burantia\b|\bpaper\s+\d+\b/.test(q)) return true;
	// “nguồn cảm hứng / năng lượng / sống” is a topic, not a citation request.
	if (/\bnguon\s+(cam hung|nang luong|song|yeu thuong|hanh phuc)\b/.test(q) && !/\b(nguon|trich dan)\b.{0,24}\b(o dau|nao|dau)\b/.test(q)) return false;
	return [
		/\b(nguon|trich dan|bang chung|dan chung)\b.{0,24}\b(o dau|nao|dau|khong|di|nhe|nha|cho minh|cho toi)\b/,
		/\b(cho|gui|kem|hien thi|neu|dan|trich|kiem chung|xac minh|chung minh)\b.{0,32}\b(nguon|trich dan|bang chung|dan chung)\b/,
		/\b(theo|tu|trong)\s+(nguon|tai lieu|sach)\b/,
		/\btrich\s+(nguyen van|dan)\b/,
		/\b(source|sources|citation|citations|reference|references|evidence)\b.{0,24}\b(please|for that|for this|where|which)\b/,
		/\b(show|give|send|include|list|cite|quote|verify|prove)\b.{0,32}\b(source|sources|citation|citations|reference|references|evidence|verbatim)\b/,
		/\bwhere\s+(did|does|do)\b.{0,32}\b(come from|say that|state that)\b/,
		/\bverbatim\b/,
	].some((pattern) => pattern.test(q));
}
