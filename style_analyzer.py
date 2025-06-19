import json
import requests
import os
import logging
import re
from datetime import datetime
import concurrent.futures
import statistics

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

GEMINI_API_ENDPOINT_TEMPLATE = "https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
CHUNK_SIZE = 10000 # Characters
CHUNK_OVERLAP = 1000 # Characters

def _call_gemini_api_helper(api_key, model_name, prompt, is_json_output=False):
    """A more robust, self-contained helper to call the Gemini API."""
    api_url = GEMINI_API_ENDPOINT_TEMPLATE.format(model_name=model_name)
    headers = {"Content-Type": "application/json"}
    
    generation_config = {"temperature": 0.2, "maxOutputTokens": 8192}
    if is_json_output:
        generation_config["response_mime_type"] = "application/json"

    payload = {
        "contents": [{'role': 'user', 'parts': [{'text': prompt}]}],
        "generationConfig": generation_config,
        "safetySettings": [
            {"category": "HARM_CATEGORY_HARASSMENT", "threshold": "BLOCK_NONE"},
            {"category": "HARM_CATEGORY_HATE_SPEECH", "threshold": "BLOCK_NONE"},
            {"category": "HARM_CATEGORY_SEXUALLY_EXPLICIT", "threshold": "BLOCK_NONE"},
            {"category": "HARM_CATEGORY_DANGEROUS_CONTENT", "threshold": "BLOCK_NONE"}
        ]
    }

    try:
        response = requests.post(f"{api_url}?key={api_key}", json=payload, headers=headers, timeout=300)
        response.raise_for_status()
        response_data = response.json()

        if not response_data.get('candidates'):
            logger.error(f"API Error: 'candidates' key missing. Response: {response_data}")
            return {"error": "Malformed response from Gemini (No candidates)."}
        
        text_content = response_data['candidates'][0]['content']['parts'][0]['text']
        return {"content": text_content}
    except requests.exceptions.RequestException as e:
        logger.error(f"API Request Error: {e}")
        return {"error": f"API call failed: {e}"}

class StyleAnalyzer:
    def __init__(self, api_key):
        if not api_key:
            raise ValueError("API key is required.")
        self.api_key = api_key
        self.model_name = "gemini-1.5-pro-latest" # Use a more powerful model for this task

    def _chunk_text(self, text):
        """Splits text into overlapping chunks."""
        if len(text) <= CHUNK_SIZE:
            return [text]
        
        chunks = []
        start = 0
        while start < len(text):
            end = start + CHUNK_SIZE
            chunks.append(text[start:end])
            start += CHUNK_SIZE - CHUNK_OVERLAP
        return chunks

    def analyze_text(self, text):
        """Performs the full multi-pass analysis on the given text."""
        chunks = self._chunk_text(text)
        logger.info(f"Analyzing text in {len(chunks)} chunk(s).")

        # --- Parallel Analysis of Chunks ---
        pass_1_results = []
        pass_2_results = []
        pass_3_results = []

        with concurrent.futures.ThreadPoolExecutor() as executor:
            # Submit Pass 1 jobs
            future_to_pass1 = {executor.submit(self._pass_1_lexical, chunk): chunk for chunk in chunks}
            for future in concurrent.futures.as_completed(future_to_pass1):
                pass_1_results.append(future.result())
            
            # Submit Pass 2 jobs
            future_to_pass2 = {executor.submit(self._pass_2_structural, chunk): chunk for chunk in chunks}
            for future in concurrent.futures.as_completed(future_to_pass2):
                pass_2_results.append(future.result())

            # Submit Pass 3 jobs
            future_to_pass3 = {executor.submit(self._pass_3_tonal, chunk): chunk for chunk in chunks}
            for future in concurrent.futures.as_completed(future_to_pass3):
                pass_3_results.append(future.result())

        # --- Aggregation ---
        aggregated_data = self._aggregate_results(pass_1_results, pass_2_results, pass_3_results)

        # --- Synthesis ---
        holistic_summary = self._synthesize_holistic_summary(aggregated_data)
        representative_excerpts = self._extract_representative_excerpts(text, holistic_summary)

        # --- Final Profile Assembly ---
        final_profile = self._generate_final_profile(aggregated_data, holistic_summary, representative_excerpts)
        
        return json.dumps(final_profile, indent=4)

    def _pass_1_lexical(self, chunk):
        logger.info("Performing Pass 1 (Lexical) on a chunk...")
        prompt = """
        Perform a deep lexical analysis on the provided text. Return a single, minified JSON object with the following keys:
        - "avgSentenceLength": A float of the average sentence length.
        - "avgWordLength": A float of the average word length.
        - "lexicalDensity": A float of the lexical density (unique words / total words).
        - "vocabularyComplexity": A string categorizing vocabulary (e.g., "Simple", "Intermediate", "Advanced", "Erudite").
        - "punctuationProfile": An object with keys "comma", "semicolon", "emDash", "colon", "parentheses" mapping to their frequency per 1000 words (float).
        - "posDensity": An object mapping "nouns", "verbs", "adjectives", "adverbs" to their percentage of total words (float).
        - "qualitativeSentenceStructure": A descriptive string about sentence structure, noting variety, common patterns, and use of fragments or run-ons.
        
        Text to analyze:
        ---
        """ + chunk
        result = _call_gemini_api_helper(self.api_key, self.model_name, prompt, is_json_output=True)
        try:
            return json.loads(result['content'])
        except (json.JSONDecodeError, KeyError):
            logger.error(f"Pass 1 failed to parse chunk response: {result.get('content')}")
            return {"error": "Pass 1 chunk analysis failed."}

    def _pass_2_structural(self, chunk):
        logger.info("Performing Pass 2 (Structural) on a chunk...")
        prompt = """
        Perform a deep structural analysis on the provided text. Return a single, minified JSON object with the following keys:
        - "avgParagraphLengthSentences": A float of the average number of sentences per paragraph.
        - "dialogueToNarrationRatio": A float (0.0 to 1.0) of the estimated dialogue-to-narration ratio.
        - "pacingAndCadence": A descriptive string about the rhythm, flow, and pacing of the prose.
        - "paragraphStructure": A descriptive string of typical paragraph structures (e.g., "Topic sentence with supporting details", "Meandering").
        - "identifiedRhetoricalDevices": An array of strings of identified rhetorical devices (e.g., ["Anaphora", "Parallelism"]).
        
        Text to analyze:
        ---
        """ + chunk
        result = _call_gemini_api_helper(self.api_key, self.model_name, prompt, is_json_output=True)
        try:
            return json.loads(result['content'])
        except (json.JSONDecodeError, KeyError):
            logger.error(f"Pass 2 failed to parse chunk response: {result.get('content')}")
            return {"error": "Pass 2 chunk analysis failed."}

    def _pass_3_tonal(self, chunk):
        logger.info("Performing Pass 3 (Tonal) on a chunk...")
        prompt = """
        Perform a deep tonal and qualitative analysis on the provided text. Return a single, minified JSON object with the following keys:
        - "primaryTone": A string describing the dominant tone.
        - "secondaryTones": An array of strings for other significant tones.
        - "pov": A string identifying the Point of View.
        - "narrativeDistance": A string describing the narrator's proximity to events (e.g., "Close and intimate", "Distant and observational").
        - "figurativeLanguageProfile": A descriptive string about the frequency, type, and complexity of metaphors, similes, etc.
        - "sensoryDetailsFocus": An array of the primary senses the author appeals to (e.g., ["Sight", "Sound"]).
        - "abstractVsConcrete": A string describing the author's focus (e.g., "Leans towards abstract concepts", "Focuses on concrete details").
        
        Text to analyze:
        ---
        """ + chunk
        result = _call_gemini_api_helper(self.api_key, self.model_name, prompt, is_json_output=True)
        try:
            return json.loads(result['content'])
        except (json.JSONDecodeError, KeyError):
            logger.error(f"Pass 3 failed to parse chunk response: {result.get('content')}")
            return {"error": "Pass 3 chunk analysis failed."}

    def _aggregate_results(self, pass1, pass2, pass3):
        logger.info("Aggregating results from all chunks...")
        # Helper to safely get and average a numeric key
        def avg_key(results, key):
            vals = [r.get(key) for r in results if isinstance(r.get(key), (int, float))]
            return statistics.mean(vals) if vals else 0
        
        # Helper to collect and count unique string values
        def collect_unique_strings(results, key):
            items = {}
            for r in results:
                val = r.get(key)
                if isinstance(val, str):
                    items[val] = items.get(val, 0) + 1
            return items

        # Helper to collect and count unique list items
        def collect_unique_list_items(results, key):
            items = {}
            for r in results:
                vals = r.get(key, [])
                if isinstance(vals, list):
                    for v in vals:
                        items[v] = items.get(v, 0) + 1
            return items

        aggregated = {
            "lexical": {
                "avgSentenceLength": avg_key(pass1, "avgSentenceLength"),
                "avgWordLength": avg_key(pass1, "avgWordLength"),
                "lexicalDensity": avg_key(pass1, "lexicalDensity"),
                "vocabularyComplexity": collect_unique_strings(pass1, "vocabularyComplexity"),
                "punctuationProfile": {k: avg_key([p.get("punctuationProfile", {}) for p in pass1], k) for k in ["comma", "semicolon", "emDash", "colon", "parentheses"]},
                "posDensity": {k: avg_key([p.get("posDensity", {}) for p in pass1], k) for k in ["nouns", "verbs", "adjectives", "adverbs"]},
                "qualitativeSentenceStructure": collect_unique_strings(pass1, "qualitativeSentenceStructure")
            },
            "structural": {
                "avgParagraphLengthSentences": avg_key(pass2, "avgParagraphLengthSentences"),
                "dialogueToNarrationRatio": avg_key(pass2, "dialogueToNarrationRatio"),
                "pacingAndCadence": collect_unique_strings(pass2, "pacingAndCadence"),
                "paragraphStructure": collect_unique_strings(pass2, "paragraphStructure"),
                "identifiedRhetoricalDevices": collect_unique_list_items(pass2, "identifiedRhetoricalDevices")
            },
            "tonal": {
                "primaryTone": collect_unique_strings(pass3, "primaryTone"),
                "secondaryTones": collect_unique_list_items(pass3, "secondaryTones"),
                "pov": collect_unique_strings(pass3, "pov"),
                "narrativeDistance": collect_unique_strings(pass3, "narrativeDistance"),
                "figurativeLanguageProfile": collect_unique_strings(pass3, "figurativeLanguageProfile"),
                "sensoryDetailsFocus": collect_unique_list_items(pass3, "sensoryDetailsFocus"),
                "abstractVsConcrete": collect_unique_strings(pass3, "abstractVsConcrete")
            }
        }
        return aggregated

    def _synthesize_holistic_summary(self, aggregated_data):
        logger.info("Synthesizing holistic summary...")
        prompt = f"""
        You are a world-class literary critic. I have performed a detailed quantitative and qualitative analysis of an author's work.
        Your task is to synthesize this structured data into a comprehensive, insightful, and well-written multi-paragraph summary of the author's unique style.
        Do not just list the data; interpret it. Explain what the data implies. Weave the metrics into a cohesive narrative about the author's voice.

        Here is the structured data:
        ---
        {json.dumps(aggregated_data, indent=2)}
        ---

        Based on this data, please provide a holistic analysis of the author's style.
        """
        result = _call_gemini_api_helper(self.api_key, self.model_name, prompt)
        return result.get("content", "Failed to generate holistic summary.")

    def _extract_representative_excerpts(self, full_text, summary):
        logger.info("Extracting representative excerpts...")
        prompt = f"""
        I have an AI-generated summary of an author's style, and the full text of their work.
        Please act as a literary analyst. Read the style summary, then carefully read the full text.
        Your task is to extract 3 to 5 short excerpts from the full text that are the most powerful and representative examples of the style described in the summary.
        Return a single, minified JSON object with one key: "excerpts", which should be an array of strings. Each string is one of the chosen excerpts.

        Style Summary:
        ---
        {summary}
        ---

        Full Text:
        ---
        {full_text[:30000]} 
        ---
        """ # Limit full text to avoid excessive prompt length
        result = _call_gemini_api_helper(self.api_key, self.model_name, prompt, is_json_output=True)
        try:
            data = json.loads(result['content'])
            return data.get("excerpts", ["Failed to extract excerpts."])
        except (json.JSONDecodeError, KeyError):
            logger.error(f"Excerpt extraction failed to parse response: {result.get('content')}")
            return ["Failed to parse excerpt response from API."]

    def _generate_final_profile(self, aggregated_data, summary, excerpts):
        logger.info("Generating final author style profile.")
        return {
            "authorStyleProfile": {
                "metadata": {
                    "analysisDate": datetime.now().strftime("%Y-%m-%d"),
                    "engineVersion": "2.0-advanced"
                },
                "holisticStylisticSummary": summary,
                "representativeExcerpts": excerpts,
                "detailedMetrics": aggregated_data
            }
        }