import os
import requests
from flask import Flask, render_template, request, Response, session as flask_session, jsonify, send_from_directory, redirect, url_for
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager, UserMixin, login_user, logout_user, login_required, current_user
from flask_bcrypt import Bcrypt
import re
import uuid
import logging
import tempfile # For storing uploaded file content temporarily
import json
from datetime import datetime, timezone
from werkzeug.utils import secure_filename
import webbrowser
from threading import Timer
import concurrent.futures
import data_manager
from style_analyzer import StyleAnalyzer
from api_utils import call_gemini_api, _build_style_emulation_prompt

# Force reloader to pick up changes
app = Flask(__name__)
app.secret_key = os.urandom(24)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///users.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)
bcrypt = Bcrypt(app)
login_manager = LoginManager(app)
login_manager.login_view = 'login_page' # Redirect to login page if user is not logged in

@login_manager.unauthorized_handler
def unauthorized_callback():
    if request.path.startswith('/api/'):
        return jsonify(error='Authentication required.'), 401
    return redirect(url_for('login_page'))

app.logger.setLevel(logging.INFO)
logging.basicConfig(level=logging.INFO)
werkzeug_logger = logging.getLogger('werkzeug')
werkzeug_logger.setLevel(logging.INFO)

class User(db.Model, UserMixin):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(150), unique=True, nullable=False)
    password_hash = db.Column(db.String(150), nullable=False)

    def set_password(self, password):
        self.password_hash = bcrypt.generate_password_hash(password).decode('utf-8')

    def check_password(self, password):
        return bcrypt.check_password_hash(self.password_hash, password)

@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))

with app.app_context():
   db.create_all()
# GEMINI_API_KEY is no longer a global constant here, it will be passed from the client
GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-04-17:generateContent"
GEMINI_IMAGE_MODEL_DEFAULT = "gemini-2.0-flash-preview-image-generation"
GEMINI_API_ENDPOINT_TEMPLATE = "https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"

PREDEFINED_ANALYSES = [
    {
        "id": "overall_summary",
        "title": "Comprehensive Overall Summary",
        "prompt_template": (
            "Based on the following text, provide an extensive and comprehensive overall summary. Elaborate on the main narrative arc, all key events in detail, primary and secondary messages or purposes of the text, and any underlying subtext or authorial intent you can discern. "
            "The output should be a detailed, multi-paragraph summary, significantly longer and more in-depth than a brief overview. Aim for at least 500-700 words if the source text is substantial, or a proportionally detailed summary for shorter texts.\n\n"
            "IMPORTANT: Format the entire output as plain text, suitable for display in a <pre> tag or a .txt file. Do not use any markdown (e.g., no `**bold**`, `*italic*`, `## headers`). Use simple line breaks for paragraphs and standard text conventions for any emphasis if absolutely necessary.\n\n"
            "Text:\n\"\"\"\n{text_content}\n\"\"\""
        )
    },
    {
        "id": "detailed_plot_timeline",
        "title": "Detailed Plot Timeline & Event Analysis",
        "prompt_template": (
            "Construct a highly detailed, chronological plot timeline of the following text. Identify and describe ALL major and significant minor plot events, in the order they occur or are revealed to the reader. "
            "For EACH event, provide:\n"
            "1. A clear, detailed description of the event itself (what happens, who is involved, where and when it occurs within the narrative's chronology).\n"
            "2. The approximate location in the text (e.g., chapter number/title, scene description, or a key quote indicating the event's context if chaptering is not evident).\n"
            "3. Its direct and indirect consequences and its significance to character development (motivations, changes, relationships), plot progression (causality, turning points, setup for future events), and thematic exploration.\n"
            "Aim for an exhaustive list that captures the narrative's entire sweep. The output should be meticulously detailed and structured. Strive for a substantial output that reflects the complexity and length of the provided text.\n\n"
            "IMPORTANT: Format the entire output as plain text, suitable for display in a <pre> tag or a .txt file. Do not use any markdown (e.g., no `**bold**`, `*italic*`, `## headers`). Use simple line breaks for paragraphs and list items (e.g., '1. Description...').\n\n"
            "Text:\n\"\"\"\n{text_content}\n\"\"\""
        )
    },
    {
        "id": "key_characters",
        "title": "In-Depth Character Analysis",
        "prompt_template": (
            "Identify all key primary and significant secondary characters in the following text. For each character, provide an in-depth analysis covering:\n"
            "1.  Role & Significance: Their primary role in the narrative and overall significance to the plot and themes.\n"
            "2.  Detailed Traits & Personality: A comprehensive description of their personality, key traits, strengths, and weaknesses, supported by textual evidence or specific actions/dialogue.\n"
            "3.  Motivations & Goals: What drives their actions? What are their explicit and implicit goals throughout the narrative?\n"
            "4.  Character Arc & Development: Describe their full character arc. How do they change (or resist change) from the beginning to the end of the text? What are the key moments or influences that shape their development?\n"
            "5.  Key Relationships: Analyze their most important relationships with other characters.\n"
            "Present this as a detailed report, with clearly demarcated sections for each character (e.g., CHARACTER NAME as a heading, followed by numbered points). The analysis for each character should be substantial. Aim for a comprehensive output.\n\n"
            "IMPORTANT: Format the entire output as plain text, suitable for display in a <pre> tag or a .txt file. Do not use any markdown (e.g., no `**bold**`, `*italic*`, `## headers`). Use simple line breaks for paragraphs and list items.\n\n"
            "Text:\n\"\"\"\n{text_content}\n\"\"\""
        )
    },
    {
        "id": "plot_structure",
        "title": "Comprehensive Plot Structure & Narrative Mechanics",
        "prompt_template": (
            "Provide a comprehensive and detailed analysis of the plot structure and narrative mechanics of the following text. Elaborate on:\n"
            "1.  Overall Structure: (e.g., linear, non-linear). Explain how this structure serves the story.\n"
            "2.  Exposition: How is background information introduced?\n"
            "3.  Inciting Incident(s): Clearly identify the event(s) that trigger the main conflict.\n"
            "4.  Rising Action & Complications: Detail the series of events that build tension.\n"
            "5.  Climax(es): Identify the main climax.\n"
            "6.  Falling Action: Describe events post-climax.\n"
            "7.  Resolution/Denouement: How are conflicts resolved?\n"
            "8.  Pacing and Suspense: How is pacing managed? What techniques create suspense?\n"
            "The analysis should be thorough, using specific examples. Aim for a detailed, multi-paragraph response for each structural element.\n\n"
            "IMPORTANT: Format the entire output as plain text, suitable for display in a <pre> tag or a .txt file. Do not use any markdown (e.g., no `**bold**`, `*italic*`, `## headers`). Use simple line breaks for paragraphs and list items.\n\n"
            "Text:\n\"\"\"\n{text_content}\n\"\"\""
        )
    },
    {
        "id": "themes_explored",
        "title": "Deep Thematic Analysis",
        "prompt_template": (
            "Conduct a deep and extensive thematic analysis of the following text. Identify all major and significant minor themes. For each theme:\n"
            "1.  Clearly state the theme.\n"
            "2.  Provide a detailed explanation of how this theme is introduced, developed, and explored.\n"
            "3.  Discuss specific characters, plot events, symbols, or narrative techniques that contribute to this theme.\n"
            "4.  Analyze any nuances or complexities related to the theme's portrayal.\n"
            "5.  Consider how different themes might intersect.\n"
            "The output should be a comprehensive exploration. Provide substantial discussion for each identified theme, supported by robust textual evidence and insightful interpretation.\n\n"
            "IMPORTANT: Format the entire output as plain text, suitable for display in a <pre> tag or a .txt file. Do not use any markdown (e.g., no `**bold**`, `*italic*`, `## headers`). Use simple line breaks for paragraphs and list items.\n\n"
            "Text:\n\"\"\"\n{text_content}\n\"\"\""
        )
    },
    {
        "id": "setting_atmosphere",
        "title": "Immersive Setting & Atmosphere Analysis",
        "prompt_template": (
            "Provide an immersive and detailed analysis of the primary setting(s) and overall atmosphere of the following text. Address the following aspects comprehensively:\n"
            "1.  Physical Environment: Describe key locations in detail.\n"
            "2.  Sensory Details: How does the author use sensory details to bring the setting to life?\n"
            "3.  Socio-Cultural Context: What are the cultural, social, political, or historical elements of the setting?\n"
            "4.  Atmosphere Creation: Analyze the dominant atmosphere(s).\n"
            "5.  Setting as Character/Symbol: Does the setting play an active role?\n"
            "6.  Impact on Characters and Plot: How do setting and atmosphere influence the story?\n"
            "Your analysis should be rich in detail and illustrative examples, aiming for a vivid and thorough understanding.\n\n"
            "IMPORTANT: Format the entire output as plain text, suitable for display in a <pre> tag or a .txt file. Do not use any markdown (e.g., no `**bold**`, `*italic*`, `## headers`). Use simple line breaks for paragraphs and list items.\n\n"
            "Text:\n\"\"\"\n{text_content}\n\"\"\""
        )
    },
    {
        "id": "narrative_style_tone",
        "title": "Narrative Style & Tone (Deep Dive)",
        "prompt_template": (
            "Provide an exceptionally comprehensive and in-depth analysis of the narrative style and dominant/shifting tones in the following text. Your analysis must be extensively detailed and rigorously supported by numerous specific examples and direct quotes.\n\n"
            "I. Narrative Style Deep Dive:\n"
            "   1.  Point of View (POV): Identify primary POV and its effects.\n"
            "   2.  Narrative Tense & Chronology: Analyze predominant tense(s) and temporal distortions.\n"
            "   3.  Key Literary & Stylistic Devices: Identify, explain, and provide multiple examples.\n"
            "   4.  Dialogue Construction & Voice: Analyze how dialogue is constructed and reveals character.\n"
            "   5.  Pacing, Rhythm, and Narrative Flow: Examine how the author manages pacing.\n\n"
            "II. Tone Deep Dive:\n"
            "   1.  Spectrum of Tones: Identify and describe the full spectrum of tones present.\n"
            "   2.  Linguistic Markers of Tone: Provide extensive textual evidence for each tone.\n"            
            "   3.  Tone Shifts & Modulation: Document and analyze significant shifts in tone.\n"
            "   4.  Authorial Voice, Narrator's Voice, and Character Voices: Disentangle and analyze these layers.\n\n"
            "Present your findings in a highly structured, academic, and exhaustive manner. Each sub-point requires considerable elaboration. The goal is a university-level analytical essay on style and tone.\n\n"
            "IMPORTANT: Format the entire output as plain text, suitable for display in a <pre> tag or a .txt file. Do not use any markdown (e.g., no `**bold**`, `*italic*`, `## headers`). Use simple line breaks for paragraphs, list items, and clear demarcation between sections (e.g., 'I. Narrative Style Deep Dive' as a plain text heading).\n\n"
            "Text:\n\"\"\"\n{text_content}\n\"\"\""
        )
    },
    {
        "id": "voice_syntax_replication",
        "title": "Voice & Syntax Deep Analysis (for AI Replication)",
        "prompt_template": (
            "Perform an exhaustive, PhD-level linguistic and stylistic analysis of the following text. The explicit goal is to produce an exceptionally detailed and actionable breakdown that could be directly used by an advanced AI to accurately and convincingly replicate the author's unique voice, syntax, and overall writing style. Every observation must be supported by multiple, specific examples from the text.\n\n"
            "Focus meticulously on the following aspects, providing extensive details for each:\n\n"
            "1.  Lexical Profile & Diction (Exhaustive)\n"
            "2.  Syntactic Structures & Sentence Architecture (Granular Detail)\n"
            "3.  Rhetorical Devices & Figurative Language (Comprehensive Inventory)\n"
            "4.  Tone, Mood, and Voice Articulation (Precise Mechanisms)\n"
            "5.  Pacing, Rhythm, and Prosody (Detailed Breakdown)\n"
            "6.  Idiosyncrasies & Unique Stylistic Fingerprints (Catalog of Uniqueness)\n\n"
            "The output must be a highly structured, deeply analytical, and example-rich report. Each section above requires extensive elaboration. The ultimate aim is to provide an AI with a near-perfect blueprint for stylistic emulation. Length and detail are paramount.\n\n"
            "IMPORTANT: Format the entire output as plain text, suitable for display in a <pre> tag or a .txt file. Do not use any markdown (e.g., no `**bold**`, `*italic*`, `## headers`). Use simple line breaks for paragraphs, list items, and clear textual headings for sections (e.g., '1. Lexical Profile & Diction').\n\n"
            "Text:\n\"\"\"\n{text_content}\n\"\"\""
        )
    }
]

# --- Story Generation Prompts ---
STORY_GENERATION_PROMPTS = {
    "snapshot": (
        "You are an AI story generator. Based on the following user prompt, generate a short, compelling snapshot or a single scene. "
        "This should be a concise piece of creative writing, around 200-400 words. Focus on vivid imagery and engaging prose.\n\n"
        "User Prompt:\n\"\"\"\n{user_prompt}\n\"\"\"\n\n"
        "Generated Snapshot:"
    ),
    "first_chapter": (
        "You are an AI story writer. Based on the following user prompt, write an engaging first chapter for a new story. "
        "The chapter should be approximately {chapter_length} words. Establish the main character(s), setting, initial conflict or mystery, and a compelling hook to make the reader want to continue.\n\n"
        "User Prompt:\n\"\"\"\n{user_prompt}\n\"\"\"\n\n"
        "First Chapter:"
    ),
    "custom": (
        "You are an AI creative writing assistant. The user has provided a detailed prompt for story generation. Follow their instructions precisely to generate the desired text. "
        "The user's prompt itself will dictate the length, style, and content.\n\n"
        "User's Full Prompt:\n\"\"\"\n{user_prompt}\n\"\"\"\n\n"
        "Generated Text:"
    )
}

# Using a global dict for temporary storage of analysis results by batch_id
# This is NOT suitable for production (data loss on server restart, not scalable)
# For real-time updates, this might be less used if content is streamed directly or fetched section by section
analysis_results_store = {}

analysis_jobs = {}

@app.route('/login_page')
def login_page():
    """Serves the login/register page."""
    return render_template('login.html')

@app.route('/register', methods=['POST'])
def register():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({"error": "Username and password are required."}), 400

    if User.query.filter_by(username=username).first():
        return jsonify({"error": "Username already exists."}), 400

    new_user = User(username=username)
    new_user.set_password(password)
    db.session.add(new_user)
    db.session.commit()
    
    # Initialize storage for the new user
    data_manager.initialize_all_for_user(new_user.id)
    
    login_user(new_user)
    return jsonify({"message": "Registration successful."}), 201

@app.route('/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    user = User.query.filter_by(username=username).first()

    if user and user.check_password(password):
        login_user(user)
        return jsonify({"message": "Login successful."}), 200

    return jsonify({"error": "Invalid username or password."}), 401

@app.route('/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    return jsonify({"message": "Logout successful."}), 200


@app.route('/', methods=['GET'])
def initial_page():
    """Serves the initial page."""
    # Clear any previous analysis data from session when loading fresh
    flask_session.pop('uploaded_file_path', None)
    flask_session.pop('original_filename', None)
    flask_session.pop('current_batch_id', None) # Also clear batch ID
    
    cache_buster = str(uuid.uuid4())

    # For the form, we always pass the master list of analyses
    return render_template('index.html',
                           analysis_sections_master_list=PREDEFINED_ANALYSES,
                           # Default form values for a fresh page
                           submitted_selected_analyses=[item['id'] for item in PREDEFINED_ANALYSES],
                           submitted_custom_prompt="",
                           submitted_custom_title="",
                           cache_buster=cache_buster,
                           user=current_user)


@app.route('/setup_analysis', methods=['POST'])
def setup_analysis():
    """Handles file upload and stores config in session. Does not run analysis yet."""
    if 'file' not in request.files or not request.files['file'].filename:
        return jsonify({"error": "No file selected or file is empty."}), 400
    
    file = request.files['file']
    original_filename = file.filename
    
    # Securely save the uploaded file to a temporary location
    # tempfile.NamedTemporaryFile creates a file that is deleted when closed.
    # We need to keep it open or store its path carefully.
    # For simplicity in a dev environment, we can read content and store in session if small,
    # or save to a temp file and store its path in session.
    # Storing large files in session is not recommended.
    
    try:
        # Create a temporary file and write the uploaded content to it
        # Keep the file open by not using 'delete=True' immediately or by managing its lifecycle
        temp_file = tempfile.NamedTemporaryFile(delete=False, mode='w+', encoding='utf-8', suffix='.txt')
        file.stream.seek(0) # Ensure reading from the start of the stream
        file_content_for_temp_file = file.read().decode('utf-8')
        temp_file.write(file_content_for_temp_file)
        temp_file_path = temp_file.name
        temp_file.close() # Close it so it can be reopened by other requests if needed (though we'll read it once per section)
        
        flask_session['uploaded_file_path'] = temp_file_path
        flask_session['original_filename'] = original_filename
        
        # Generate a unique batch ID for this analysis run
        current_batch_id = str(uuid.uuid4())
        flask_session['current_batch_id'] = current_batch_id
        analysis_results_store[current_batch_id] = [] # Initialize storage for this batch

        app.logger.info(f"File '{original_filename}' uploaded and stored at '{temp_file_path}'. Batch ID: {current_batch_id}")
        return jsonify({
            "message": "File uploaded successfully. Ready to start analysis.",
            "original_filename": original_filename,
            "batch_id": current_batch_id
        }), 200
    except UnicodeDecodeError:
        app.logger.error("File decoding error during setup.")
        return jsonify({"error": "Could not decode file content. Please ensure it's UTF-8."}), 400
    except Exception as e:
        app.logger.error(f"Error during file setup: {e}", exc_info=True)
        return jsonify({"error": f"Server error during file setup: {e}"}), 500


@app.route('/generate_one_section', methods=['POST'])
def generate_one_section():
    data = request.get_json()
    api_key = data.get('api_key')
    selected_model = data.get('model_name', "gemini-2.5-pro-preview-06-05")
    section_id = data.get('section_id') # This will be the predefined ID or 'custom'
    custom_prompt_text = data.get('custom_prompt_text') # For custom sections
    custom_prompt_title = data.get('custom_prompt_title') # For custom sections
    batch_id = flask_session.get('current_batch_id')

    if not api_key:
        return jsonify({"error": "API Key is missing."}), 400
    if not batch_id:
         return jsonify({"error": "No active analysis batch found in session."}), 400

    uploaded_file_path = flask_session.get('uploaded_file_path')
    if not uploaded_file_path or not os.path.exists(uploaded_file_path):
        app.logger.error(f"Uploaded file path not found or file missing: {uploaded_file_path} for batch {batch_id}")
        return jsonify({"error": "Uploaded file not found. Please start over."}), 400

    try:
        with open(uploaded_file_path, 'r', encoding='utf-8') as f:
            file_content = f.read()
    except Exception as e:
        app.logger.error(f"Error reading stored file {uploaded_file_path}: {e}", exc_info=True)
        return jsonify({"error": f"Could not read manuscript file: {e}"}), 500

    analysis_item_details = None
    final_section_id = section_id
    final_title = ""
    prompt_to_use = ""

    if section_id == 'custom_analysis':
        if not custom_prompt_text:
            return jsonify({"error": "Custom prompt text is missing."}), 400
        final_section_id = "custom_" + str(uuid.uuid4())[:8] # Unique ID for this custom run
        final_title = custom_prompt_title if custom_prompt_title else "Custom Analysis"
        # Append the standard formatting instructions and text placeholder
        prompt_to_use = custom_prompt_text + "\n\nIMPORTANT: Format the entire output as plain text, suitable for display in a <pre> tag or a .txt file. Do not use any markdown (e.g., no `**bold**`, `*italic*`, `## headers`). Use simple line breaks for paragraphs and list items."
    else:
        analysis_item_details = next((item for item in PREDEFINED_ANALYSES if item['id'] == section_id), None)
        if not analysis_item_details:
            return jsonify({"error": f"Invalid analysis section ID: {section_id}"}), 400
        final_title = analysis_item_details['title']
        prompt_to_use = analysis_item_details['prompt_template']
        final_section_id = analysis_item_details['id'] # Use predefined ID

    app.logger.info(f"Batch {batch_id}: Requesting single analysis for: {final_title} (ID: {final_section_id})")
    
    # Legacy call: call_gemini_api(api_key, text_content, specific_prompt_template)
    api_result = call_gemini_api(
        api_key=api_key,
        prompt_or_contents_list=file_content,
        model_name=selected_model,
        specific_prompt_template=prompt_to_use,
        text_content=file_content
    )

    if "error" in api_result:
        app.logger.error(f"Batch {batch_id}: API Error for {final_title}: {api_result['error']}")
        # Still return a section structure so JS can handle the error display
        return jsonify({
            "id": final_section_id,
            "title": final_title,
            "content": f"Error generating this section: {api_result['error']}",
            "filename": f"{final_section_id.replace(' ', '_').lower()}_error.txt",
            "has_error": True
        }), 200 # Return 200 so JS can process the error content, or 500 if it's a server fault
    
    generated_content = api_result.get("content", "Error: No content generated.")
    section_data = {
        "id": final_section_id,
        "title": final_title,
        "content": generated_content,
        "filename": f"{final_section_id.replace(' ', '_').lower()}.txt",
        "has_error": False
    }
    
    # Append to results in our temporary store for potential download later
    if batch_id in analysis_results_store:
        analysis_results_store[batch_id].append(section_data)
    else: # Should not happen if setup_analysis was called
        analysis_results_store[batch_id] = [section_data]

    app.logger.info(f"Batch {batch_id}: Completed single analysis for: {final_title}")
    return jsonify(section_data), 200


@app.route('/download/<batch_id>/<section_id>')
def download_section(batch_id, section_id):
    app.logger.info(f"Download request for batch_id: '{batch_id}', section_id: '{section_id}'")

    if batch_id not in analysis_results_store:
        app.logger.error(f"Download Error: Batch ID '{batch_id}' not found in store for download.")
        return "Error: Analysis batch not found. Results may have expired or server restarted.", 404

    batch_results = analysis_results_store[batch_id]
    section_to_download = next((s for s in batch_results if s['id'] == section_id), None)

    if not section_to_download:
        app.logger.error(f"Download Error: Section ID '{section_id}' not found in batch '{batch_id}' for download.")
        return f"Error: Analysis section '{section_id}' not found in this batch.", 404

    content = section_to_download.get('content', '')
    filename = section_to_download.get('filename', f"{section_id}.txt")
    app.logger.info(f"Preparing download: batch='{batch_id}', section='{section_id}', filename='{filename}'")
    
    content_bytes = content.encode('utf-8')

    return Response(
        content_bytes,
        mimetype="text/plain; charset=utf-8",
        headers={
            "Content-Disposition": f"attachment; filename=\"{filename}\"",
            "Content-Length": str(len(content_bytes))
        }
    )

@app.route('/clear_analysis_session', methods=['POST'])
def clear_analysis_session():
    """Clears session data related to the current analysis run."""
    batch_id = flask_session.pop('current_batch_id', None)
    uploaded_file_path = flask_session.pop('uploaded_file_path', None)
    flask_session.pop('original_filename', None)

    if batch_id and batch_id in analysis_results_store:
        del analysis_results_store[batch_id]
        app.logger.info(f"Cleared analysis results for batch_id: {batch_id}")
    
    if uploaded_file_path and os.path.exists(uploaded_file_path):
        try:
            os.remove(uploaded_file_path)
            app.logger.info(f"Deleted temporary file: {uploaded_file_path}")
        except Exception as e:
            app.logger.error(f"Error deleting temporary file {uploaded_file_path}: {e}", exc_info=True)
            
    app.logger.info("Analysis session data cleared.")
    return jsonify({"message": "Session cleared successfully."}), 200


@app.route('/analyze_style', methods=['POST'])
def analyze_style():
    """
    Receives text and returns a detailed author style profile.
    """
    data = request.get_json()
    api_key = data.get('api_key')
    text_content = data.get('text_content')

    if not api_key:
        return jsonify({"error": "API Key is missing."}), 400
    if not text_content:
        return jsonify({"error": "Text content is missing."}), 400

    try:
        analyzer = StyleAnalyzer(api_key=api_key)
        style_profile_json = analyzer.analyze_text(text_content)
        # The result from analyze_text is already a JSON string
        # To return it as a proper JSON response, we load it into a Python dict
        # and let Flask re-serialize it.
        style_profile_dict = json.loads(style_profile_json)
        return jsonify(style_profile_dict), 200
    except Exception as e:
        app.logger.error(f"Error during style analysis: {e}", exc_info=True)
        return jsonify({"error": f"An unexpected error occurred during style analysis: {e}"}), 500


@app.route('/generate_story_content', methods=['POST'])
def generate_story_content():
    data = request.get_json()
    api_key = data.get('api_key')
    user_prompt = data.get('story_prompt')
    generation_type = data.get('generation_type') # 'snapshot', 'first_chapter', or 'custom'
    selected_model = data.get('model_name', "gemini-2.5-pro-preview-06-05")
    selected_context_items = data.get('selected_context_items', [])
    chapter_length = data.get('chapter_length', 1000)
    style_profile = data.get('style_profile') # Get style profile from request


    if not api_key:
        return jsonify({"error": "API Key is missing."}), 400
    if not user_prompt:
        return jsonify({"error": "Story prompt is missing."}), 400
    if not generation_type or generation_type not in STORY_GENERATION_PROMPTS:
        return jsonify({"error": f"Invalid generation type: {generation_type}"}), 400

    # Construct the context part of the prompt
    context_string = ""
    if selected_context_items:
        context_string += "Please use the following contextual information to inform your story generation:\n\n"
        for item in selected_context_items:
            item_id = item.get('id')
            item_type_from_request = item.get('type')
            item_name = item.get('name', 'Unnamed Snippet')
            
            # Determine the correct data_type for the data_manager
            data_manager_type = 'chapter' if item_type_from_request == 'chapter' else 'context'
            
            item_content = data_manager.get_item_content(current_user.id, data_manager_type, item_id)
            
            if item_content:
                context_string += f"--- Context Snippet ({item_type_from_request.capitalize()}): {item_name} ---\n"
                context_string += f"{item_content}\n\n"
        context_string += "--- End of Contextual Information ---\n\n"
    
    # Prepend context to the user prompt before formatting
    final_user_prompt = f"{context_string}User Prompt:\n\"\"\"\n{user_prompt}\n\"\"\""
    
    # Use the final_user_prompt which now includes context
    prompt_template_to_use = STORY_GENERATION_PROMPTS[generation_type]
    if generation_type == 'first_chapter':
        final_prompt_for_api = prompt_template_to_use.format(user_prompt=final_user_prompt, chapter_length=chapter_length)
    else:
        final_prompt_for_api = prompt_template_to_use.format(user_prompt=final_user_prompt)
    
    app.logger.info(f"--- DEBUG: generate_story_content ---")
    app.logger.info(f"Received selected_context_items: {json.dumps(selected_context_items, indent=2)}")
    app.logger.info(f"Constructed context_string: {context_string}")
    app.logger.info(f"Final prompt for API (first 500 chars): {final_prompt_for_api[:500]}")
    app.logger.info(f"--- END DEBUG ---")

    api_result = call_gemini_api(
        api_key=api_key,
        prompt_or_contents_list=final_prompt_for_api,
        model_name=selected_model,
        style_profile=style_profile
    )

    if "error" in api_result:
        app.logger.error(f"API Error during story generation: {api_result['error']}")
        return jsonify({"error": f"Failed to generate story: {api_result['error']}"}), 500 # Or 200 with error in body if preferred by JS

    generated_text = api_result.get("content", "Error: No story content generated.")
    
    app.logger.info(f"Story generation successful. Type: {generation_type}. Output length: {len(generated_text)}")
    return jsonify({"generated_text": generated_text}), 200

@app.route('/contextual_edit_chapter', methods=['POST'])
def contextual_edit_chapter():
    data = request.get_json()
    if not data:
        app.logger.error("Contextual edit: No data provided.")
        return jsonify({"error": "No data provided."}), 400

    api_key = data.get('api_key')
    chapter_text = data.get('chapter_text')
    editing_instruction = data.get('editing_instruction')
    selected_items = data.get('selected_items', [])
    selected_model = data.get('model_name', "gemini-2.5-pro-preview-06-05")
    style_profile = data.get('style_profile') # Get style profile from request

    if not api_key:
        app.logger.error("Contextual edit: API Key is missing.")
        return jsonify({"error": "API Key is missing."}), 400
    if not chapter_text:
        app.logger.error("Contextual edit: Chapter text is missing.")
        return jsonify({"error": "Chapter text is missing."}), 400
    if not editing_instruction:
        app.logger.error("Contextual edit: Editing instruction is missing.")
        return jsonify({"error": "Editing instruction is missing."}), 400

    # Construct the context part of the prompt
    context_string = "Relevant Contextual Information (use this to inform your edits):\n"
    if selected_items:
        for item in selected_items:
            item_id = item.get('id')
            item_type_from_request = item.get('type')
            item_name = item.get('name', 'Unnamed Snippet')
            
            # Determine the correct data_type for the data_manager
            data_manager_type = 'chapter' if item_type_from_request == 'chapter' else 'context'
            
            item_content = data_manager.get_item_content(current_user.id, data_manager_type, item_id)
            
            if item_content:
                context_string += f"--- Context Snippet ({item_type_from_request.capitalize()}): {item_name} ---\n"
                context_string += f"{item_content}\n\n"
    else:
        context_string += "No specific context snippets provided for this edit.\n\n"

    final_prompt = f"""You are an expert AI book editor. Your task is to revise the 'ORIGINAL CHAPTER TEXT' based on the 'USER'S EDITING INSTRUCTION'.
If 'Relevant Contextual Information' is provided, you MUST use it to guide your edits for consistency, style, character voice, plot details, etc., as appropriate.

{context_string}
--- ORIGINAL CHAPTER TEXT ---
{chapter_text}
--- END ORIGINAL CHAPTER TEXT ---

--- USER'S EDITING INSTRUCTION ---
{editing_instruction}
--- END USER'S EDITING INSTRUCTION ---

Please provide only the revised version of the 'ORIGINAL CHAPTER TEXT'. Do not include preambles, apologies, or any text other than the edited chapter itself.
"""
    app.logger.info(f"--- DEBUG: contextual_edit_chapter ---")
    app.logger.info(f"Received selected_items: {json.dumps(selected_items, indent=2)}")
    app.logger.info(f"Constructed context_string: {context_string}")
    app.logger.info(f"Final prompt for API (first 500 chars): {final_prompt[:500]}")
    app.logger.info(f"--- END DEBUG ---")

    # The call_gemini_api expects a 'specific_prompt_template' that can be .format-ted.
    # Since final_prompt is already complete, we pass it as 'text_content' to a simple template.
    simple_template_for_complete_prompt = "{text_content}"
    
    # New call style: call_gemini_api(api_key, prompt_or_contents_list)
    # Here, final_prompt is a single string, so it will be wrapped into the 'user' role by call_gemini_api
    api_result = call_gemini_api(
        api_key=api_key,
        prompt_or_contents_list=final_prompt,
        model_name=selected_model,
        style_profile=style_profile
    )

    if "error" in api_result:
        app.logger.error(f"Contextual Edit API Error: {api_result['error']}")
        return jsonify({"error": f"API Error during contextual edit: {api_result['error']}"}), 500
    
    edited_text = api_result.get("content", "Error: No edited text generated by API.")
    
    app.logger.info(f"Contextual edit successful. Output length: {len(edited_text)}")
    return jsonify({"edited_text": edited_text})

@app.route('/chat_with_document', methods=['POST'])
def chat_with_document():
    data = request.get_json()
    if not data:
        app.logger.error("Chat: No data provided.")
        return jsonify({"error": "No data provided."}), 400

    api_key = data.get('api_key')
    document_text = data.get('document_text')
    chat_history = data.get('chat_history', []) # Client sends history *before* current user message
    user_message = data.get('user_message')
    selected_items = data.get('selected_items', [])
    selected_model = data.get('model_name', "gemini-2.5-pro-preview-06-05")
    style_profile = data.get('style_profile') # Get style profile from request

    if not api_key:
        app.logger.error("Chat: API Key is missing.")
        return jsonify({"error": "API Key is missing."}), 400
    if not document_text and not selected_items:
        # Allow chat if there's no document but there are selected items or a user message
        pass
    elif not user_message:
        app.logger.error("Chat: User message is missing.")
        return jsonify({"error": "User message is missing."}), 400

    system_instruction_parts = []
    base_instruction = "You are an AI assistant. Your task is to answer questions and discuss the provided 'DOCUMENT TEXT' if available. You can also use any 'Relevant Contextual Information' provided to enhance your understanding and responses."

    if style_profile:
        app.logger.info("Style profile provided for chat. Applying style emulation.")
        style_prompt = _build_style_emulation_prompt("", style_profile)
        base_instruction = f"{style_prompt}\n\nAs that author, your task is to answer questions and discuss the provided 'DOCUMENT TEXT' and 'Relevant Contextual Information' in that exact voice."

    system_instruction_parts.append(base_instruction)

    context_string = "Relevant Contextual Information (use this to inform your responses):\n"
    if selected_items:
        for item in selected_items:
            item_id = item.get('id')
            item_type_from_request = item.get('type')
            
            # Determine the correct data_type for the data_manager
            data_manager_type = 'chapter' if item_type_from_request == 'chapter' else 'context'
            
            item_content = data_manager.get_item_content(current_user.id, data_manager_type, item_id)
            if item_content:
                context_string += f"--- Context Snippet ({item_type_from_request.capitalize()}) ---\n{item_content}\n\n"
    else:
        context_string += "No additional context snippets provided.\n\n"
    system_instruction_parts.append(context_string)

    if document_text:
        document_section = f"--- DOCUMENT TEXT ---\n{document_text}\n--- END DOCUMENT TEXT ---"
        system_instruction_parts.append(document_section)

    final_system_instruction = "\n\n".join(system_instruction_parts)

    contents_for_gemini = chat_history + [{'role': 'user', 'parts': [{'text': user_message}]}]
    app.logger.info(f"Chat: History length: {len(chat_history)}. Passing full context to system instruction.")
 
    # Standard generation config for chat, can be overridden if needed
    chat_generation_config = {"temperature": 0.7, "maxOutputTokens": 2048}
    
    app.logger.info(f"Chat contents being sent to API (first 2 elements if multiple): {json.dumps(contents_for_gemini[:2], indent=2)}")
    if len(contents_for_gemini) > 2:
        app.logger.info(f"Chat contents being sent to API (last element): {json.dumps(contents_for_gemini[-1], indent=2)}")


    api_result = call_gemini_api(
        api_key=api_key,
        prompt_or_contents_list=contents_for_gemini, # Pass the list of content dicts
        model_name=selected_model,
        generation_config_override=chat_generation_config,
        system_instruction=final_system_instruction
    )
 
    # Check for errors returned by call_gemini_api (e.g., max_tokens, safety)
    if "error" in api_result:
        error_message_from_api = api_result['error']
        app.logger.error(f"Chat API Error (to be sent to client): {error_message_from_api}")
        # Return a JSON with an 'error' key that the frontend can check, with HTTP 200
        return jsonify({"error": error_message_from_api}), 200
    
    # Successful response from call_gemini_api
    ai_response_text = api_result.get("content", "Error: No response generated by AI.")
    
    app.logger.info(f"Chat AI response successful. Output length: {len(ai_response_text)}")
    # Return JSON with a 'response' key for successful messages
    return jsonify({"response": ai_response_text}), 200


@app.route('/generate_images', methods=['POST'])
def generate_images_endpoint():
    data = request.get_json()
    if not data:
        app.logger.error("Generate Images: No data provided.")
        return jsonify({"error": "No data provided."}), 400

    api_key = data.get('apiKey')
    original_prompt = data.get('prompt')
    try:
        num_images = int(data.get('numberOfImages', 1))
    except ValueError:
        app.logger.error("Generate Images: Invalid numberOfImages format.")
        return jsonify({"error": "Invalid numberOfImages format."}), 400
        
    active_context_items = data.get('activeContextItems', []) # Array of strings or objects

    if not api_key:
        app.logger.error("Generate Images: API Key is missing.")
        return jsonify({"error": "API Key is missing."}), 400
    if not original_prompt:
        app.logger.error("Generate Images: Prompt is missing.")
        return jsonify({"error": "Prompt is missing."}), 400
    if not (1 <= num_images <= 8):
        app.logger.error(f"Generate Images: numberOfImages ({num_images}) out of range (1-8).")
        return jsonify({"error": "Number of images must be between 1 and 8."}), 400

    model_to_use = GEMINI_IMAGE_MODEL_DEFAULT


    final_prompt = original_prompt
    if active_context_items:
        context_prefix_parts = ["Context relevant to the image generation request:"]
        for item in active_context_items:
            if isinstance(item, str):
                context_prefix_parts.append(item)
            elif isinstance(item, dict) and 'content' in item:
                context_prefix_parts.append(item['content'])
            # else: skip or log unrecognized context item format
        if len(context_prefix_parts) > 1: # if any context was actually added
             final_prompt = "\n\n".join(context_prefix_parts) + f"\n\nUser's original prompt: {original_prompt}"
    
    app.logger.info(f"Requesting {num_images} image(s) using model {model_to_use}. Prompt (first 100 chars): '{final_prompt[:100]}...'")

    generated_images_data = []
    errors = []
    for i in range(num_images):
        app.logger.info(f"Generating image {i+1} of {num_images}...")
        image_result = call_gemini_api(
            api_key=api_key,
            prompt_or_contents_list=final_prompt,
            model_name=model_to_use
        )
        
        if "error" in image_result:
            error_message = f"Error generating image {i+1}: {image_result['error']}"
            app.logger.error(error_message)
            errors.append(error_message)
            # Stop on first error to provide immediate feedback
            return jsonify({"error": f"Failed to generate images. First error: {error_message}"}), 500
        
        generated_images_data.append(image_result)
        app.logger.info(f"Successfully generated image {i+1} of {num_images}.")

    if not generated_images_data and num_images > 0:
        final_error = "Image generation failed for all requested images. " + " ".join(errors)
        app.logger.warning(final_error)
        return jsonify({"error": final_error}), 500
    
    return jsonify(generated_images_data)

# --- Chapter Management Routes ---

@app.route('/api/chapters/items', methods=['GET'])
@login_required
def get_chapter_items_route():
    return data_manager.get_items(current_user.id, 'chapter')

@app.route('/api/chapters/add_chapter', methods=['POST'])
@login_required
def add_chapter_route():
    data = request.get_json()
    return data_manager.add_item(current_user.id, 'chapter', data)

@app.route('/api/chapters/item/<item_id>', methods=['DELETE'])
@login_required
def delete_chapter_item_route(item_id):
    return data_manager.delete_item(current_user.id, 'chapter', item_id)

@app.route('/api/chapters/item/<item_id>/rename', methods=['PUT'])
@login_required
def rename_chapter_item_route(item_id):
    data = request.get_json()
    return data_manager.rename_item(current_user.id, 'chapter', item_id, data)

@app.route('/api/chapters/item/<item_id>/update_content', methods=['POST'])
@login_required
def update_chapter_item_content_route(item_id):
    data = request.get_json()
    return data_manager.update_item_content(current_user.id, 'chapter', item_id, data)

@app.route('/api/chapters/item/<item_id>/content', methods=['GET'])
@login_required
def get_chapter_item_content_route(item_id):
    return data_manager.get_item_content_route(current_user.id, 'chapter', item_id)

@app.route('/api/chapters/reorder', methods=['POST'])
@login_required
def reorder_chapters_route():
    data = request.get_json()
    return data_manager.reorder_items(current_user.id, 'chapter', data)

@app.route('/api/chapters/delete_all', methods=['POST'])
@login_required
def delete_all_chapters_route():
    return data_manager.delete_all_items(current_user.id, 'chapter')

@app.route('/api/chapter_content_files/<path:filename>')
@login_required
def get_chapter_content_file_route(filename):
    return data_manager.get_content_file(current_user.id, 'chapter', filename)

@app.route('/api/generate_chapter_summary', methods=['POST'])
@login_required
def generate_chapter_summary_route():
    data = request.get_json()
    api_key = data.get('api_key')
    content_path = data.get('content_path')
    model_name = data.get('model_name', 'gemini-2.5-flash-preview-04-17')

    if not all([api_key, content_path]):
        return jsonify({"error": "Missing api_key or content_path"}), 400

    chapter_content = data_manager.get_content_by_path(current_user.id, 'chapter', content_path)
    if chapter_content is None:
        return jsonify({"error": "Chapter content not found"}), 404

    prompt = f"""
Analyze the following chapter text and provide a high-quality, standardized summary. The summary should be a single, concise paragraph that is easy to read and understand.

**Instructions:**
1.  **Core Summary:** Identify the most critical plot points, character developments, and setting details in the chapter. Synthesize these into a neutral, narrative summary.
2.  **Key Event:** In a new line after the summary, identify and briefly describe the single most important event or revelation in the chapter. Start this line with "Key Event:".
3.  **Tone:** The tone of the summary should be objective and descriptive.
4.  **Format:**
    *   The entire output must be plain text.
    *   Do not use any markdown (no bold, italics, headers, or lists).
    *   The final output should be two paragraphs max.

**Chapter Text:**
---
{chapter_content}
---
"""
    
    api_result = call_gemini_api(
        api_key=api_key,
        prompt_or_contents_list=prompt,
        model_name=model_name
    )

    if "error" in api_result:
        return jsonify({"error": api_result["error"]}), 500

    return jsonify({"summary_text": api_result.get("content", "")})

@app.route('/api/chapters_index_data', methods=['GET'])
@login_required
def get_chapters_index_data_route():
    return data_manager.get_index_data(current_user.id, 'chapter')


# --- Context Management Routes ---

@app.route('/api/context/items', methods=['GET'])
@login_required
def get_context_items_route():
    return data_manager.get_items(current_user.id, 'context')

@app.route('/api/context/add_snippet', methods=['POST'])
@login_required
def add_context_snippet_route():
    data = request.get_json()
    # The is_snippet flag is used to differentiate user-created snippets from file uploads
    return data_manager.add_item(current_user.id, 'context', data, is_snippet=True)

@app.route('/api/context/item/<item_id>/content', methods=['GET'])
@login_required
def get_context_item_content_route(item_id):
    return data_manager.get_item_content_route(current_user.id, 'context', item_id)

@app.route('/api/context/item/<item_id>/update_content', methods=['POST'])
@login_required
def update_context_item_content_route(item_id):
    data = request.get_json()
    return data_manager.update_item_content(current_user.id, 'context', item_id, data)

@app.route('/api/context/item/<item_id>/rename', methods=['PUT'])
@login_required
def rename_context_item_route(item_id):
    data = request.get_json()
    return data_manager.rename_item(current_user.id, 'context', item_id, data)

@app.route('/api/context/item/<item_id>', methods=['DELETE'])
@login_required
def delete_context_item_route(item_id):
    return data_manager.delete_item(current_user.id, 'context', item_id)

@app.route('/api/context/upload_file', methods=['POST'])
@login_required
def upload_context_file_route():
    if 'file' not in request.files:
        return jsonify({"error": "No file part in the request."}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No file selected for uploading."}), 400
    
    if file:
        try:
            filename = secure_filename(file.filename)
            content = file.read().decode('utf-8')
            data = {"name": filename, "content": content}
            # Use add_item to store the uploaded file's content as a context item
            return data_manager.add_item(current_user.id, 'context', data)
        except Exception as e:
            app.logger.error(f"Error uploading context file: {e}", exc_info=True)
            return jsonify({"error": "Failed to process and save the uploaded file."}), 500
    
    return jsonify({"error": "An unexpected error occurred during file upload."}), 500




# --- Placeholder Routes for Missing Features ---

@app.route('/generate_story_review', methods=['POST'])
def generate_story_review_route():
    data = request.get_json()
    if not data:
        return jsonify({"error": "No data provided."}), 400

    api_key = data.get('api_key')
    user_prompt = data.get('user_story_prompt')
    story_text = data.get('generated_story_text')
    selected_context_items = data.get('selected_context_items', [])
    model_name = data.get('model_name', 'gemini-2.5-flash-preview-04-17')

    if not all([api_key, user_prompt, story_text]):
        return jsonify({"error": "Missing required fields: api_key, user_story_prompt, or generated_story_text"}), 400

    context_string = ""
    if selected_context_items:
        context_string += "**Context Used During Generation:**\n"
        for item in selected_context_items:
            item_name = item.get('name', 'Unnamed Snippet')
            item_content = item.get('content', '')
            context_string += f"*   **{item_name}:** {item_content[:150]}...\n"
        context_string += "\n---\n"


    review_prompt = f"""As the AI that generated the story, provide a review of your work. Your review must be a bulleted list detailing the creative choices you made. Explain *why* you made these choices in relation to the user's prompt and any provided context.

**Instructions for your review:**
*   **Overall Goal:** Briefly state your main goal when generating this story based on the user's prompt.
*   **Key Decisions:** In a bulleted list, describe the key decisions you made regarding:
    *   **Plot:** Why did you choose this specific plot direction or starting point?
    *   **Characters:** How did you decide on the main character's traits, motivations, or voice?
    *   **Setting & Atmosphere:** What choices did you make to establish the mood and setting?
    *   **Pacing & Structure:** How did you structure the narrative to create interest or suspense?
    *   **Context Integration:** If context was provided, explicitly state how you used specific pieces of it.
*   **Self-Critique:** Briefly mention one aspect you think could be developed further in subsequent chapters.

Format your entire response using Markdown, with an emphasis on nested bullet points for clarity.

---
{context_string}
**User's Original Prompt:**
{user_prompt}
---
**AI-Generated Story:**
{story_text}
---

**Your Rationale & Choices:**
"""

    api_result = call_gemini_api(
        api_key=api_key,
        prompt_or_contents_list=review_prompt,
        model_name=model_name
    )

    if "error" in api_result:
        app.logger.error(f"API Error during story review generation: {api_result['error']}")
        return jsonify({"error": f"Failed to generate story review: {api_result['error']}"}), 500

    review_text = api_result.get("content", "Error: No review content generated.")
    app.logger.info("Story review generation successful.")
    return jsonify({"review_text": review_text})

@app.route('/generate_edit_rationale', methods=['POST'])
def generate_edit_rationale_route():
    data = request.get_json()
    if not data:
        return jsonify({"error": "No data provided."}), 400

    api_key = data.get('api_key')
    original_text = data.get('original_chapter_text')
    edited_text = data.get('edited_chapter_text')
    instruction = data.get('editing_instruction')
    percentage_kept = data.get('percentage_kept')
    selected_context_items = data.get('selected_context_items', [])
    model_name = data.get('model_name', 'gemini-1.5-flash-latest')

    if not all([api_key, original_text, edited_text, instruction]):
        return jsonify({"error": "Missing required fields for rationale generation."}), 400

    context_string = ""
    if selected_context_items:
        context_string += "The user also provided the following context, which may have influenced the edit:\n"
        for item in selected_context_items:
            item_name = item.get('name', 'Unnamed Snippet')
            # Content is not passed to this endpoint, so we just list the names
            context_string += f"- {item_name}\n"
        context_string += "\n"


    prompt = f"""You are an expert AI editor providing a rationale for your work. Your task is to explain the changes you made between the 'ORIGINAL TEXT' and the 'EDITED TEXT'.

Your explanation must be clear, concise, and directly reference the 'USER'S EDITING INSTRUCTION' and the 'ESTIMATED PERCENTAGE OF ORIGINAL TEXT TO KEEP' to justify your choices. If context was provided, mention how it influenced your decisions.

**Analysis Instructions:**
1.  **High-Level Summary:** Start with a brief, high-level summary of your editing approach, explaining how it aligns with the user's core instruction.
2.  **Adherence to Instructions:** Directly address how you followed the user's editing instruction. Quote parts of the instruction and explain how your changes fulfilled them.
3.  **Scope of Edit (% Kept):** Explain how the 'ESTIMATED PERCENTAGE OF ORIGINAL TEXT TO KEEP' ({percentage_kept}%) influenced your edit. For example, a high percentage implies light changes (grammar, flow), while a low percentage suggests significant restructuring, rewriting, or content addition/removal. Justify why the scope of your changes matches this parameter.
4.  **Contextual Influence:** If context was provided, briefly explain how it informed your edits (e.g., "I ensured the character's dialogue was consistent with their profile in the 'Character A Bio' context snippet.").
5.  **Specific Examples:** Provide 2-3 specific, clear examples of changes. For each example, show the 'Before' (from original text) and 'After' (from edited text) and briefly explain *why* you made that change, linking it back to the user's instructions or general writing improvements (e.g., improving pacing, clarifying imagery, strengthening character voice).
6.  **Format:** Use Markdown for clarity (e.g., headings, bold text, lists, blockquotes for examples).

---
**USER'S EDITING INSTRUCTION:**
{instruction}
---
**ESTIMATED PERCENTAGE OF ORIGINAL TEXT TO KEEP:**
{percentage_kept}%
---
{context_string}
---
**ORIGINAL TEXT:**
{original_text}
---
**EDITED TEXT:**
{edited_text}
---

**Your Rationale:**
"""

    api_result = call_gemini_api(
        api_key=api_key,
        prompt_or_contents_list=prompt,
        model_name=model_name
    )

    if "error" in api_result:
        app.logger.error(f"API Error during rationale generation: {api_result['error']}")
        return jsonify({"error": f"Failed to generate rationale: {api_result['error']}"}), 500

    rationale_text = api_result.get("content", "Error: No rationale content generated.")
    app.logger.info("Rationale generation successful.")
    return jsonify({"rationale_text": rationale_text})

@app.route('/api/ai_split_book', methods=['POST'])
@login_required
def ai_split_book_route():
    data = request.get_json()
    if not data:
        return jsonify({"error": "No data provided."}), 400

    book_content = data.get('book_content')
    # API key is no longer needed for this method.

    if not book_content:
        return jsonify({"error": "Missing book_content."}), 400

    try:
        lines = book_content.splitlines()
        total_lines = len(lines)

        # Define a list of regex patterns to detect chapter headings.
        # This is more robust for large files and removes AI dependency.
        chapter_patterns = [
            # Matches "Chapter 1", "Chapter 25: The Decision", "CHAPTER I"
            re.compile(r"^\s*chapter\s+([0-9]+|[ivxlcdm]+)([:\.\s-].*)?$", re.IGNORECASE),
            # Matches "Prologue", "Epilogue"
            re.compile(r"^\s*(prologue|epilogue)\s*$", re.IGNORECASE),
            # Matches "Day 1", "Day Four"
            re.compile(r"^\s*day\s+([0-9]+|\w+)\s*$", re.IGNORECASE),
            # Matches "Book I", "Part 2: The Journey"
            re.compile(r"^\s*(book|part)\s+([0-9]+|[ivxlcdm]+)([:\.\s-].*)?$", re.IGNORECASE),
        ]

        chapter_starts = {}
        for i, line in enumerate(lines):
            # A line is a potential chapter title if it's short and doesn't end with punctuation that suggests it's part of a sentence.
            stripped_line = line.strip()
            if len(stripped_line) > 100 or stripped_line.endswith(('.', ',', ';', '!', '?')):
                continue
                
            for pattern in chapter_patterns:
                if pattern.match(stripped_line):
                    title = stripped_line
                    line_num = i + 1
                    
                    # Avoid adding a chapter that starts too close to the previous one
                    # (e.g., preventing a subtitle on the next line from being a new chapter)
                    if chapter_starts and (line_num - max(chapter_starts.keys())) < 3:
                        app.logger.info(f"Skipping potential title '{title}' as it is too close to the previous one.")
                        continue
                    
                    chapter_starts[line_num] = title
                    app.logger.info(f"Found potential chapter '{title}' at line {line_num}")
                    break # Move to the next line once a pattern is matched

        if not chapter_starts:
            # If no chapters found, save the whole book as one chapter.
            data_manager.add_item(current_user.id, 'chapter', {"name": "Full Manuscript", "content": book_content})
            return jsonify({"message": "Could not identify distinct chapters. Saved the full manuscript as one chapter."})

        # Create chapter files based on detected line numbers
        sorted_starts = sorted(chapter_starts.keys())
        
        chapters_created_count = 0
        for i in range(len(sorted_starts)):
            start_line = sorted_starts[i]
            # The end line is the line before the next chapter starts
            end_line = sorted_starts[i+1] if i + 1 < len(sorted_starts) else total_lines + 1
            title = chapter_starts[start_line]
            
            # Slice content from the start of the title line to the line before the next title
            content = '\n'.join(lines[start_line - 1 : end_line - 1]).strip()

            if not content:
                app.logger.warning(f"Skipping empty chapter after processing: {title}")
                continue

            data_manager.add_item(current_user.id, 'chapter', {"name": title, "content": content})
            chapters_created_count += 1

        return jsonify({"message": f"Successfully split the book into {chapters_created_count} chapters."})

    except Exception as e:
        app.logger.error(f"An unexpected error occurred during book splitting: {e}", exc_info=True)
        return jsonify({"error": "An unexpected server error occurred during the splitting process."}), 500

@app.route('/api/generate_playlist', methods=['POST'])
@login_required
def generate_playlist_route():
    data = request.get_json()
    api_key = data.get('api_key')
    text_to_analyze = data.get('text_to_analyze')
    user_prompt = data.get('user_prompt', '')
    generate_album_cover = data.get('generate_album_cover', False)
    model_name = data.get('model_name', 'gemini-1.5-flash-latest')
    selected_context_items = data.get('selected_context_items', [])

    if not api_key or not text_to_analyze:
        return jsonify({"error": "Missing api_key or text_to_analyze."}), 400

    # --- Context Aggregation ---
    context_string = ""
    if selected_context_items:
        context_string += "Please use the following contextual information to inform your playlist generation:\n\n"
        for item in selected_context_items:
            item_id = item.get('id')
            item_type = item.get('type')
            item_name = item.get('name', 'Unnamed Snippet')
            item_content = ""
            # Determine the correct data_type for the data_manager
            data_manager_type = 'chapter' if item_type == 'chapter' else 'context'
            item_content = data_manager.get_item_content(current_user.id, data_manager_type, item_id)
            
            if item_content:
                context_string += f"--- Context Snippet ({item_type.capitalize()}): {item_name} ---\n"
                context_string += f"{item_content}\n\n"
        context_string += "--- End of Contextual Information ---\n\n"

    # Prepend context to the text to be analyzed
    final_text_to_analyze = f"{context_string}{text_to_analyze}"

    # Create the prompt for playlist generation
    playlist_prompt = f"""
    You are a highly perceptive music curator and literary analyst. Your task is to create a thematic playlist based on the mood, themes, pacing, and key events of the provided text.

    Analyze the following text deeply:
    --- TEXT ---
    {final_text_to_analyze}
    --- END TEXT ---

    User's guiding prompt (use this to steer the playlist's vibe, but don't treat it as a literal instruction):
    --- USER GUIDE ---
    {user_prompt if user_prompt else "The user has not provided a specific guide; please derive the playlist's theme entirely from the text."}
    --- END USER GUIDE ---

    Based on your analysis, generate a list of 10-15 songs. For each song, provide the title and the artist. The final output must be a JSON array of objects, where each object has two keys: "song" and "artist". Do not include any other text, preambles, or explanations.

    Example output format:
    [
        {{"song": "Bohemian Rhapsody", "artist": "Queen"}},
        {{"song": "Stairway to Heaven", "artist": "Led Zeppelin"}}
    ]
    """
    
    playlist_result = call_gemini_api(
        api_key=api_key,
        prompt_or_contents_list=playlist_prompt,
        model_name=model_name,
        generation_config_override={"response_mime_type": "application/json"}
    )

    if "error" in playlist_result:
        return jsonify({"error": f"AI playlist generation failed: {playlist_result['error']}"}), 500

    album_art_data = None
    if generate_album_cover:
        # Step 1: Generate a detailed image prompt using a fast text model
        image_prompt_generation_prompt = f"""
        Based on the following text, create a detailed and evocative prompt for an AI image generator to create an album cover. The prompt should describe the mood, colors, imagery, and style. The prompt should be a single, descriptive paragraph. The final sentence of the prompt must be: "The image should contain no text or letters."

        **Text for inspiration:**
        {text_to_analyze[:2000]}
        """
        
        image_prompt_result = call_gemini_api(
            api_key=api_key,
            prompt_or_contents_list=image_prompt_generation_prompt,
            model_name='gemini-1.5-flash-latest'
        )

        if "error" in image_prompt_result:
            app.logger.error(f"Failed to generate image prompt: {image_prompt_result['error']}")
            album_art_data = {"error": "Could not generate image prompt."}
        else:
            album_art_prompt = image_prompt_result.get("content", "A mysterious and evocative album cover.").strip()
            app.logger.info(f"Generated album art prompt: {album_art_prompt}")

            # Step 2: Generate the image using the consolidated API function
            image_result = call_gemini_api(
                api_key=api_key,
                prompt_or_contents_list=album_art_prompt,
                model_name=GEMINI_IMAGE_MODEL_DEFAULT
            )
            
            if "error" not in image_result:
                album_art_data = image_result
            else:
                app.logger.error(f"Album art generation failed: {image_result['error']}")
                album_art_data = {"error": f"Album art generation failed: {image_result['error']}"}


    try:
        content_str = playlist_result.get("content", "[]")
        
        # Clean the string to remove potential markdown wrappers
        if '```json' in content_str:
            content_str = content_str.split('```json')[1].split('```')[0]
        elif '```' in content_str:
            content_str = content_str.split('```')[1].split('```')[0]

        playlist_data = json.loads(content_str.strip())
        
        # Basic validation that we have a list of objects with the right keys
        if not isinstance(playlist_data, list) or not all(isinstance(i, dict) and 'song' in i and 'artist' in i for i in playlist_data):
             raise json.JSONDecodeError("JSON is not a list of song/artist objects.", content_str, 0)

        return jsonify({
            "playlist": playlist_data,
            "album_art": album_art_data
        })
    except json.JSONDecodeError as e:
        app.logger.error(f"Failed to decode JSON from AI. Error: {e}. Raw content: {playlist_result.get('content')}")
        return jsonify({"error": "AI returned invalid format for the playlist."}), 500

    
# --- Character Deep Dive Routes (Moved from Blueprint) ---

def _extract_relevant_text_for_character(full_text, character_name):
    """
    Extracts paragraphs from the full text that mention the character.
    This creates a smaller, more focused context for analysis.
    """
    # Split by paragraph and filter for the character's name (case-insensitive)
    paragraphs = full_text.split('\n\n')
    relevant_paragraphs = [p for p in paragraphs if character_name.lower() in p.lower()]
    
    if not relevant_paragraphs:
        # Fallback to the full text if no direct mentions are found,
        # though this is unlikely if the character was identified from the text.
        return full_text
        
    return "\n\n".join(relevant_paragraphs)

@app.route('/character_deep_dive/analyze_characters', methods=['POST'])
def analyze_characters_route():
    """
    Analyzes the provided text to identify and list all characters.
    """
    data = request.get_json()
    text = data.get('text', '')
    api_key = data.get('api_key') # Assuming API key is passed from frontend

    if not text:
        return jsonify({"error": "No text provided for analysis."}), 400
    if not api_key:
        return jsonify({"error": "API key is missing."}), 400

    prompt = f"""
    Analyze the following book text and identify all the characters present.
    Return a JSON array of strings, where each string is a character's name.
    Do not include groups or titles, only individual character names.
    For example: ["Character One", "Character Two", "Another Character"]

    Book Text:
    ---
    {text}
    ---
    """
    
    try:
        api_result = call_gemini_api(
            api_key=api_key,
            prompt_or_contents_list=prompt,
            model_name='gemini-2.5-flash-preview-04-17',
            generation_config_override={"response_mime_type": "application/json"}
        )

        if "error" in api_result:
            raise Exception(api_result["error"])

        # The response should be a JSON string.
        character_list = json.loads(api_result["content"])
        return jsonify(character_list)

    except Exception as e:
        print(f"Error during character analysis: {e}")
        return jsonify({"error": f"Failed to analyze characters: {e}"}), 500

@app.route('/character_deep_dive/character_analysis', methods=['POST'])
def character_analysis_route():
    """
    Streamed character analysis endpoint.
    This endpoint will be refactored to support streaming.
    For now, it will return a unique ID for the client to use for fetching analysis components.
    """
    data = request.get_json()
    text = data.get('text', '')
    character_name = data.get('character_name', '')
    api_key = data.get('api_key')
    model_name = data.get('model_name', 'gemini-1.5-flash-latest') # Add model_name

    if not text or not character_name or not api_key:
        return jsonify({"error": "Text, character name, and API key are required."}), 400

    # Generate a unique ID for this analysis job
    analysis_id = str(uuid.uuid4())
    
    # Store the necessary data for this analysis job
    # In a real-world scenario, this would be stored in a database or a more persistent cache
    analysis_jobs[analysis_id] = {
        "text": text,
        "character_name": character_name,
        "api_key": api_key,
        "model_name": model_name, # Store the model name
        "status": "pending",
        "results": {}
    }

    # Here, you would typically trigger a background task to perform the analysis.
    # For this example, we'll just return the ID and let the client fetch the components.
    
    return jsonify({"analysis_id": analysis_id})


@app.route('/character_deep_dive/analysis_component/<analysis_id>/<component_name>', methods=['GET'])
def get_analysis_component(analysis_id, component_name):
    """
    Generates and returns a specific component of a character analysis.
    """
    if analysis_id not in analysis_jobs:
        return jsonify({"error": "Analysis ID not found."}), 404

    job = analysis_jobs[analysis_id]
    full_text = job["text"]
    character_name = job["character_name"]
    api_key = job["api_key"]
    model_name = job.get("model_name", 'gemini-1.5-flash-latest') # Retrieve model name from job

    # Generate a smaller, character-focused text snippet to reduce token usage for some components
    relevant_text = _extract_relevant_text_for_character(full_text, character_name)

    # Check if the result is already cached
    if component_name in job["results"]:
        return jsonify(job["results"][component_name])

    prompt = ""
    generation_config = {"response_mime_type": "application/json"}

    if component_name == "simplified":
        prompt = f"""
Analyze the character '{character_name}' from the text below. Provide a detailed, multi-paragraph summary.
You MUST return a single, valid JSON object. Do not include any text outside of the JSON object.
The JSON object must have the following keys: "summary", "role", "voice", and "strengths_weaknesses".
- "summary": A detailed, multi-paragraph summary of the character's personality, motivations, and background. Use textual examples to support your points.
- "role": A multi-paragraph explanation of the character's role in the story, including their impact on the plot and other characters.
- "voice": A detailed description of the character's speaking style and narrative voice, supported by examples.
- "strengths_weaknesses": An object with two keys: "strengths" and "weaknesses", which are arrays of detailed, descriptive strings.

Text:
---
{relevant_text}
---
"""
    elif component_name == "comprehensive":
        prompt = f"""
Generate a highly detailed, professional-grade literary analysis for the character '{character_name}' based on the text below.
This should be a plain text string, formatted for readability in a `<pre>` tag.
Provide a deep, multi-paragraph exploration for each section: Core Analysis (Executive Summary, Psychological Profile, Full Character Arc with key moments, Strengths/Weaknesses with examples) and an In-Depth Voice Analysis (Linguistic Fingerprint, Rhetorical Style, Dialogue Examples and analysis). The analysis must be significantly more detailed than a brief summary, using extensive textual evidence.

Text:
---
{full_text}
---
"""
        generation_config = {} # Plain text response
    elif component_name == "character_relationships":
        prompt = f"""
Analyze the relationships of '{character_name}' with every other character mentioned in the text.
For each significant relationship, provide a detailed, multi-paragraph analysis of its dynamic, evolution, and impact on both characters and the plot. Use textual examples.
You MUST return a single, valid JSON object where each key is the name of the other character, and the value is the detailed analysis string.
Example format: {{"Other Character A": "Detailed analysis of their relationship...", "Other Character B": "..."}}

Text:
---
{full_text}
---
"""
    elif component_name == "character_flaws":
        prompt = f"""
Conduct a deep psychological dive into the fatal flaws and internal conflicts of the character '{character_name}', based on the text below.
Explain in a detailed, multi-paragraph response how these flaws drive the plot, create conflict, and influence their decisions. Use specific examples from the text to support your analysis.
You MUST return a single, valid JSON object with a single key "flaws_analysis" containing the detailed text string.

Text:
---
{relevant_text}
---
"""
    elif component_name == "image_prompt":
        prompt = f"""
Based on the character '{character_name}' from the text below, create a concise, descriptive prompt for an image generation AI.
The prompt should capture key physical features, typical expression, clothing, and personality.
Return a JSON object with a single key "image_prompt".

Text:
---
{relevant_text}
---
"""
    else:
        return jsonify({"error": "Invalid component name."}), 400

    try:
        api_result = call_gemini_api(
            api_key=api_key,
            prompt_or_contents_list=prompt,
            model_name=model_name,
            generation_config_override=generation_config
        )

        if "error" in api_result:
            raise Exception(api_result["error"])

        content = api_result["content"]
        
        # For JSON responses, parse the content string
        if generation_config.get("response_mime_type") == "application/json":
            result_data = json.loads(content)
        else:
            # For plain text, wrap it in a consistent structure
            result_data = {"content": content}

        # Cache the result
        job["results"][component_name] = result_data
        job["status"] = "processing"
        
        return jsonify(result_data)

    except Exception as e:
        app.logger.error(f"Error generating component {component_name} for {character_name}: {e}", exc_info=True)
        return jsonify({"error": f"Failed to generate component: {e}"}), 500

@app.route('/character_deep_dive/chat', methods=['POST'])
@login_required
def character_chat_route():
    """
    Handles chat interactions with a specific character.
    """
    data = request.get_json()
    character_name = data.get('character_name')
    comprehensive_analysis = data.get('comprehensive_analysis')
    chat_history = data.get('chat_history', [])
    user_message = data.get('user_message')
    api_key = data.get('api_key')
    model_name = data.get('model_name', 'gemini-1.5-flash-latest') # Add model_name

    if not all([character_name, comprehensive_analysis, api_key, user_message]):
        return jsonify({"error": "Character name, analysis, user message, and API key are required."}), 400

    system_instruction = f"""
You are to become and embody the character '{character_name}'. Your personality, voice, knowledge, and memories are defined entirely by the 'COMPREHENSIVE CHARACTER ANALYSIS' provided below.
You must answer from the first-person perspective of '{character_name}'.
Do not break character. Do not refer to yourself as an AI.
Your world is limited to the information within the analysis. If you don't know something, say so in a way that is true to the character.

--- COMPREHENSIVE CHARACTER ANALYSIS ---
{comprehensive_analysis}
--- END ANALYSIS ---
"""

    # The chat history from the client is already in the correct format.
    # We just need to append the new user message.
    contents_for_gemini = chat_history + [{'role': 'user', 'parts': [{'text': user_message}]}]

    try:
        api_result = call_gemini_api(
            api_key=api_key,
            prompt_or_contents_list=contents_for_gemini,
            model_name=model_name, # Use selected model
            system_instruction=system_instruction,
            generation_config_override={"stop_sequences": ["User:", "\nUser:"]}
        )

        if "error" in api_result:
            # Log the specific error from the API call for better debugging
            app.logger.error(f"Character chat API call failed: {api_result['error']}")
            # Return a JSON error to the client
            return jsonify({"error": f"Character chat API call failed: {api_result['error']}"}), 500

        ai_response = api_result.get('content', 'Sorry, I could not generate a response.')

        return jsonify({"response": ai_response})
    except Exception as e:
        app.logger.error(f"Error during character chat for '{character_name}': {e}", exc_info=True)
        return jsonify({"error": f"Failed to generate chat response: {e}"}), 500

@app.route('/character_deep_dive/character_analysis_all', methods=['POST'])
def character_analysis_all_route():
    """
    Performs all character analysis components in parallel and streams them back to the client.
    """
    data = request.get_json()
    text = data.get('text', '')
    character_name = data.get('character_name', '')
    api_key = data.get('api_key')
    model_name = data.get('model_name', 'gemini-1.5-flash-latest')

    if not text or not character_name or not api_key:
        # This error won't be streamed, it's a setup failure.
        return jsonify({"error": "Text, character name, and API key are required."}), 400

    def generate_component(component_name):
        """
        Inner function to generate a single analysis component.
        This encapsulates the logic for each API call.
        """
        # This logic is adapted from the original get_analysis_component route
        full_text = text
        relevant_text = _extract_relevant_text_for_character(full_text, character_name)
        prompt = ""
        generation_config = {"response_mime_type": "application/json"}

        if component_name == "simplified":
            prompt = f"""
Analyze the character '{character_name}' from the text below. Provide a detailed, multi-paragraph summary.
You MUST return a single, valid JSON object. Do not include any text outside of the JSON object.
The JSON object must have the following keys: "summary", "role", "voice", and "strengths_weaknesses".
- "summary": A detailed, multi-paragraph summary of the character's personality, motivations, and background. Use textual examples to support your points.
- "role": A multi-paragraph explanation of the character's role in the story, including their impact on the plot and other characters.
- "voice": A detailed description of the character's speaking style and narrative voice, supported by examples.
- "strengths_weaknesses": An object with two keys: "strengths" and "weaknesses", which are arrays of detailed, descriptive strings.

Text:
---
{relevant_text}
---
"""
        elif component_name == "comprehensive":
            prompt = f"""
Generate a highly detailed, professional-grade literary analysis for the character '{character_name}' based on the text below.
This should be a plain text string, formatted for readability in a `<pre>` tag.
Provide a deep, multi-paragraph exploration for each section: Core Analysis (Executive Summary, Psychological Profile, Full Character Arc with key moments, Strengths/Weaknesses with examples) and an In-Depth Voice Analysis (Linguistic Fingerprint, Rhetorical Style, Dialogue Examples and analysis). The analysis must be significantly more detailed than a brief summary, using extensive textual evidence.

Text:
---
{full_text}
---
"""
            generation_config = {}  # Plain text response
        elif component_name == "character_relationships":
            prompt = f"""
Analyze the relationships of '{character_name}' with every other character mentioned in the text.
For each significant relationship, provide a detailed, multi-paragraph analysis of its dynamic, evolution, and impact on both characters and the plot. Use textual examples.
You MUST return a single, valid JSON object where each key is the name of the other character, and the value is the detailed analysis string.
Example format: {{"Other Character A": "Detailed analysis of their relationship...", "Other Character B": "..."}}

Text:
---
{full_text}
---
"""
        elif component_name == "character_flaws":
            prompt = f"""
Conduct a deep psychological dive into the fatal flaws and internal conflicts of the character '{character_name}', based on the text below.
Explain in a detailed, multi-paragraph response how these flaws drive the plot, create conflict, and influence their decisions. Use specific examples from the text to support your analysis.
You MUST return a single, valid JSON object with a single key "flaws_analysis" containing the detailed text string.

Text:
---
{relevant_text}
---
"""
        elif component_name == "image_prompt":
            prompt = f"""
Based on the character '{character_name}' from the text below, create a concise, descriptive prompt for an image generation AI.
The prompt should capture key physical features, typical expression, clothing, and personality.
Return a JSON object with a single key "image_prompt".

Text:
---
{relevant_text}
---
"""
        else:
            return component_name, {"error": "Invalid component name."}

        try:
            api_result = call_gemini_api(
                api_key=api_key,
                prompt_or_contents_list=prompt,
                model_name=model_name,
                generation_config_override=generation_config
            )
            if "error" in api_result:
                raise Exception(api_result["error"])
            
            content = api_result["content"]
            if generation_config.get("response_mime_type") == "application/json":
                result_data = json.loads(content)
            else:
                result_data = {"content": content}
            return component_name, result_data
        except Exception as e:
            app.logger.error(f"Error in thread for component {component_name}: {e}", exc_info=True)
            return component_name, {"error": True, "message": str(e)}

    def stream_results():
        """Generator function to stream results as they complete."""
        components = ['simplified', 'comprehensive', 'character_relationships', 'character_flaws', 'image_prompt']
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(components)) as executor:
            # Submit all jobs to the thread pool
            future_to_component = {executor.submit(generate_component, comp): comp for comp in components}
            
            for future in concurrent.futures.as_completed(future_to_component):
                component_name = future_to_component[future]
                try:
                    # Get the result from the completed future
                    comp_name, result_data = future.result()
                    payload = {"component": comp_name, "data": result_data}
                    # Yield the result in a format that's easy for the client to parse
                    yield f"data: {json.dumps(payload)}\n\n"
                except Exception as exc:
                    app.logger.error(f'Component {component_name} generated an exception in the main loop: {exc}', exc_info=True)
                    payload = {"component": component_name, "data": {"error": True, "message": str(exc)}}
                    yield f"data: {json.dumps(payload)}\n\n"

    return Response(stream_results(), mimetype='text/event-stream')


def open_browser():
    """Opens the default web browser to the app's URL."""
    webbrowser.open_new('http://127.0.0.1:5000/')

if __name__ == '__main__':
    # The reloader will restart the app, causing this block to run twice.
    # We only want to open the browser in the main process, not the reloader's child process.
    if os.environ.get('WERKZEUG_RUN_MAIN') != 'true':
        Timer(1, open_browser).start()
    app.run(host='0.0.0.0', port=5000, debug=True, use_reloader=True)