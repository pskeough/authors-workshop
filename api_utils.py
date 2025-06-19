import requests
import os
import logging

# It's better to get the logger from the current app context if possible,
# but for a standalone util, a named logger is a good practice.
log = logging.getLogger(__name__)

GEMINI_API_ENDPOINT_TEMPLATE = "https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
def _build_style_emulation_prompt(original_prompt, style_profile):
    """Constructs a master prompt for style emulation."""
    if not style_profile or 'authorStyleProfile' not in style_profile:
        return original_prompt

    profile = style_profile['authorStyleProfile']
    summary = profile.get('holisticStylisticSummary', '')
    excerpts = profile.get('representativeExcerpts', [])

    emulation_prompt = f"""
You are a master writer tasked with perfectly emulating an author's style for a new piece of writing.
You must adhere strictly to the stylistic parameters derived from a deep analysis of their work.

--- AUTHOR STYLE BLUEPRINT ---
{summary}
--- END STYLE BLUEPRINT ---

To further calibrate your writing, here are representative passages from the author. Replicate the rhythm, pacing, and structure exactly:

--- STYLE EXAMPLES ---
{"\n\n---\n\n".join(excerpts)}
--- END STYLE EXAMPLES ---

Now, applying this exact style, fulfill the following user request:
--- USER REQUEST ---
{original_prompt}
--- END USER REQUEST ---
"""
    return emulation_prompt

def call_gemini_api(api_key, prompt_or_contents_list, model_name="gemini-2.5-flash-preview-04-17", specific_prompt_template=None, text_content=None, generation_config_override=None, style_profile=None, system_instruction=None):
    if not api_key:
        log.error("API Key was not provided to call_gemini_api function.")
        return {"error": "API Key is missing."}

    api_url = GEMINI_API_ENDPOINT_TEMPLATE.format(model_name=model_name)
    gemini_api_url_with_key = f"{api_url}?key={api_key}"

    # This logic seems a bit tangled. Let's clarify the priority.
    # 1. If prompt_or_contents_list is a list, use it directly.
    # 2. If specific_prompt_template is given, format it with text_content.
    # 3. Otherwise, use prompt_or_contents_list as the basic prompt text.

    final_prompt_text = ""
    contents = []

    if isinstance(prompt_or_contents_list, list):
        contents = prompt_or_contents_list
    elif specific_prompt_template and text_content is not None:
        final_prompt_text = specific_prompt_template.format(text_content=text_content)
    elif isinstance(prompt_or_contents_list, str):
        final_prompt_text = prompt_or_contents_list
    else:
        return {"error": "Invalid prompt configuration provided."}

    # Apply style emulation if a profile is provided and we have a final prompt text
    if style_profile and final_prompt_text:
        final_prompt_text = _build_style_emulation_prompt(final_prompt_text, style_profile)


    if not contents and final_prompt_text:
        contents = [{'role': 'user', 'parts': [{'text': final_prompt_text}]}]

    safety_settings = [
        {"category": "HARM_CATEGORY_HARASSMENT", "threshold": "BLOCK_MEDIUM_AND_ABOVE"},
        {"category": "HARM_CATEGORY_HATE_SPEECH", "threshold": "BLOCK_MEDIUM_AND_ABOVE"},
        {"category": "HARM_CATEGORY_SEXUALLY_EXPLICIT", "threshold": "BLOCK_MEDIUM_AND_ABOVE"},
        {"category": "HARM_CATEGORY_DANGEROUS_CONTENT", "threshold": "BLOCK_MEDIUM_AND_ABOVE"}
    ]

    payload = {
        "contents": contents,
        "safetySettings": safety_settings,
    }

    if "image" in model_name:
        # For image models, relax safety settings and set image-specific config
        for setting in payload["safetySettings"]:
            setting["threshold"] = "BLOCK_NONE"
        
        # This is the key change for native image generation
        generation_config = {
            "responseModalities": ["TEXT", "IMAGE"]
        }
        if generation_config_override:
            generation_config.update(generation_config_override)
        payload["generationConfig"] = generation_config

    else:
        # For text models, apply the default config and any overrides
        generation_config = {
            "temperature": 0.7,
            "topP": 1,
            "topK": 1,
            "maxOutputTokens": 32768,
        }
        if generation_config_override:
            generation_config.update(generation_config_override)
        payload["generationConfig"] = generation_config
    
    if system_instruction:
        payload["system_instruction"] = {'role': 'system', 'parts': [{'text': system_instruction}]}


    headers = {"Content-Type": "application/json"}

    try:
        api_response = requests.post(gemini_api_url_with_key, json=payload, headers=headers, timeout=300)
        api_response.raise_for_status()
        response_data = api_response.json()

        if response_data.get('candidates'):
            first_candidate = response_data['candidates'][0]
            finish_reason = first_candidate.get('finishReason')

            if finish_reason == 'STOP':
                if 'content' in first_candidate and 'parts' in first_candidate['content']:
                    text_part = None
                    image_part = None
                    for part in first_candidate['content']['parts']:
                        if 'text' in part:
                            text_part = part['text']
                        elif 'inlineData' in part:
                            image_part = part['inlineData']
                    
                    if image_part:
                        # If there's an image, it's the primary content we care about
                        return {
                            "imageData": image_part['data'],
                            "accompanyingText": text_part or "Generated Image"
                        }
                    elif text_part:
                        # If only text, return that
                        return {"content": text_part}
                    else:
                        log.warning("API response part contains neither text nor inlineData.")
                        return {"error": "API response part is empty."}
                else:
                    log.warning("API response candidate finished with STOP but is missing 'content' or 'parts'.")
                    return {"error": "API response was empty."}
            else:
                log.warning(f"API call did not finish successfully. Reason: {finish_reason}")
                safety_ratings_detail = ""
                if 'safetyRatings' in first_candidate:
                    safety_ratings_detail = f" Safety Ratings: {first_candidate['safetyRatings']}"
                return {"error": f"Content generation failed. Reason: {finish_reason}.{safety_ratings_detail}"}
        
        elif response_data.get('promptFeedback') and response_data['promptFeedback'].get('blockReason'):
            reason = response_data['promptFeedback']['blockReason']
            log.warning(f"API call blocked. Reason: {reason}")
            return {"error": f"Content blocked by API due to: {reason}."}
            
        else:
            log.error(f"Unexpected API response structure: {response_data}")
            return {"error": "No candidates returned from API and no block reason provided."}

    except requests.exceptions.Timeout:
        log.error("API call timed out.")
        return {"error": "The API call timed out (5 minutes)."}
    except requests.exceptions.RequestException as e:
        error_detail = str(e)
        if e.response is not None:
            try:
                error_content = e.response.json()
                error_detail = error_content.get("error", {}).get("message", str(e))
            except ValueError:
                error_detail = e.response.text if e.response.text else str(e)
        log.error(f"API Request Error: {error_detail}")
        return {"error": f"API call failed: {error_detail}"}