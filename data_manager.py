import os
import json
import uuid
from datetime import datetime, timezone
from flask import jsonify, current_app
from werkzeug.utils import secure_filename

USER_DATA_DIR = "user_data"

DATA_TYPE_CONFIGS = {
    'context': {
        'subdir': "context",
        'content_subdir': "content_files",
        'index_filename': "context_index.json"
    },
    'chapter': {
        'subdir': "chapters",
        'content_subdir': "content_files",
        'index_filename': "chapter_index.json"
    }
}

def _get_paths(user_id, data_type):
    """Helper to get all necessary paths for a given user and data type."""
    if not user_id:
        return None, None, None
    config = DATA_TYPE_CONFIGS.get(data_type)
    if not config:
        return None, None, None
    
    base_dir = os.path.join(USER_DATA_DIR, str(user_id), config['subdir'])
    content_dir = os.path.join(base_dir, config['content_subdir'])
    index_file = os.path.join(base_dir, config['index_filename'])
    return base_dir, content_dir, index_file

def init_storage(user_id, data_type):
    """Ensures the storage directories and index file exist for a data type for a specific user."""
    _, content_dir, index_file = _get_paths(user_id, data_type)
    if not content_dir or not index_file:
        raise ValueError(f"Invalid data_type or user_id provided.")

    os.makedirs(content_dir, exist_ok=True)
    if not os.path.exists(index_file):
        with open(index_file, 'w', encoding='utf-8') as f:
            json.dump([], f)
    current_app.logger.info(f"User {user_id}'s {data_type} storage initialized.")

def initialize_all_for_user(user_id):
    """Initializes all storage types for a given user."""
    for data_type in DATA_TYPE_CONFIGS:
        init_storage(user_id, data_type)

def read_index(user_id, data_type):
    """Reads the index for a given data type from its JSON file for a specific user."""
    _, _, index_file = _get_paths(user_id, data_type)
    try:
        with open(index_file, 'r', encoding='utf-8') as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        current_app.logger.warning(f"Index file not found or invalid for user {user_id}, data_type {data_type}. Reinitializing.")
        init_storage(user_id, data_type)
        return []

def write_index(user_id, data_type, data):
    """Writes the index for a given data type to its JSON file for a specific user."""
    _, _, index_file = _get_paths(user_id, data_type)
    with open(index_file, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=4)

def get_item_content(user_id, data_type, item_id):
    """Reads and returns the actual text content for a given item_id for a specific user."""
    _, content_dir, _ = _get_paths(user_id, data_type)
    index_data = read_index(user_id, data_type)
    item = next((i for i in index_data if i['id'] == item_id), None)
    if item and item.get('content_path'):
        content_file_path = os.path.join(content_dir, item['content_path'])
        if os.path.exists(content_file_path):
            try:
                with open(content_file_path, 'r', encoding='utf-8') as f:
                    return f.read()
            except Exception as e:
                current_app.logger.error(f"Error reading content file {content_file_path} for item {item_id}: {e}")
                return None
    return None

def get_content_by_path(user_id, data_type, content_path):
    """Reads and returns content based on the relative content_path for a specific user."""
    _, content_dir, _ = _get_paths(user_id, data_type)
    full_path = os.path.join(content_dir, content_path)
    if os.path.exists(full_path):
        try:
            with open(full_path, 'r', encoding='utf-8') as f:
                return f.read()
        except Exception as e:
            current_app.logger.error(f"Error reading content file {full_path}: {e}")
    return None


def add_item(user_id, data_type, data, is_snippet=False):
    if not data or 'name' not in data or 'content' not in data:
        return jsonify({"error": f"Missing name or content for {data_type}."}), 400

    name = data['name']
    content = data['content']
    item_type = "snippet" if is_snippet else data_type
    
    item_id = str(uuid.uuid4())
    timestamp = datetime.now(timezone.utc).isoformat()
    
    safe_filename_base = secure_filename(name[:50]) if name else item_type
    content_filename = f"{item_id}_{safe_filename_base}.txt"
    
    _, content_dir, _ = _get_paths(user_id, data_type)
    full_content_path = os.path.join(content_dir, content_filename)

    try:
        with open(full_content_path, 'w', encoding='utf-8') as f:
            f.write(content)
    except IOError as e:
        current_app.logger.error(f"Failed to write content to {full_content_path}: {e}")
        return jsonify({"error": "Failed to save content."}), 500

    index_data = read_index(user_id, data_type)
    new_item = {
        "id": item_id,
        "name": name,
        "type": item_type,
        "original_filename": None,
        "content_path": content_filename,
        "timestamp": timestamp
    }
    index_data.append(new_item)
    write_index(user_id, data_type, index_data)
    
    current_app.logger.info(f"Added {data_type} '{name}' with ID {item_id} for user {user_id}.")
    return jsonify(new_item), 201

def get_items(user_id, data_type):
    index_data = read_index(user_id, data_type)
    
    # Sort chapters naturally by name to handle "Chapter 1", "Chapter 10", etc. correctly
    if data_type == 'chapter':
        def natural_sort_key(s):
            # This key function splits the string into text and number parts
            # to sort them naturally. e.g., "Chapter 10" comes after "Chapter 2".
            import re
            return [int(text) if text.isdigit() else text.lower() for text in re.split('([0-9]+)', s['name'])]
        
        index_data.sort(key=natural_sort_key)

    return jsonify(index_data)

def delete_item(user_id, data_type, item_id):
    index_data = read_index(user_id, data_type)
    item_to_delete = next((item for item in index_data if item['id'] == item_id), None)

    if not item_to_delete:
        return jsonify({"error": "Item not found."}), 404

    if item_to_delete.get('content_path'):
        _, content_dir, _ = _get_paths(user_id, data_type)
        content_file_to_delete = os.path.join(content_dir, item_to_delete['content_path'])
        if os.path.exists(content_file_to_delete):
            try:
                os.remove(content_file_to_delete)
            except OSError as e:
                current_app.logger.error(f"Error deleting content file {content_file_to_delete}: {e}")

    updated_index_data = [item for item in index_data if item['id'] != item_id]
    write_index(user_id, data_type, updated_index_data)
    
    return jsonify({"message": "Item deleted successfully."}), 200

def rename_item(user_id, data_type, item_id, data):
    if not data or 'newName' not in data:
        return jsonify({"error": "Missing newName in request."}), 400

    new_name = data['newName'].strip()
    if not new_name:
        return jsonify({"error": "New name cannot be empty."}), 400

    index_data = read_index(user_id, data_type)
    item_to_rename = next((item for item in index_data if item['id'] == item_id), None)

    if not item_to_rename:
        return jsonify({"error": "Item not found."}), 404

    item_to_rename['name'] = new_name
    item_to_rename['timestamp'] = datetime.now(timezone.utc).isoformat()
    
    write_index(user_id, data_type, index_data)
    return jsonify(item_to_rename), 200

def update_item_content(user_id, data_type, item_id, data):
    if not data or 'content' not in data:
        return jsonify({"error": "Missing content in request."}), 400

    new_content = data['content']
    index_data = read_index(user_id, data_type)
    item_to_update = next((item for item in index_data if item['id'] == item_id), None)

    if not item_to_update:
        return jsonify({"error": "Item not found."}), 404

    if item_to_update.get('content_path'):
        _, content_dir, _ = _get_paths(user_id, data_type)
        content_file_to_update = os.path.join(content_dir, item_to_update['content_path'])
        try:
            with open(content_file_to_update, 'w', encoding='utf-8') as f:
                f.write(new_content)
        except IOError as e:
            current_app.logger.error(f"Error writing to content file {content_file_to_update}: {e}")
            return jsonify({"error": "Failed to write to content file."}), 500
    else:
        return jsonify({"error": "Item has no content path, cannot update."}), 500

    item_to_update['timestamp'] = datetime.now(timezone.utc).isoformat()
    write_index(user_id, data_type, index_data)
    return jsonify(item_to_update), 200

def get_item_content_route(user_id, data_type, item_id):
    content = get_item_content(user_id, data_type, item_id)
    if content is not None:
        return jsonify({"id": item_id, "content": content})
    else:
        return jsonify({"error": "Content not found for item."}), 404

def reorder_items(user_id, data_type, data):
    if not data or 'ordered_ids' not in data:
        return jsonify({"error": "Missing 'ordered_ids' in request."}), 400

    ordered_ids = data['ordered_ids']
    if not isinstance(ordered_ids, list):
        return jsonify({"error": "'ordered_ids' must be a list."}), 400

    index_data = read_index(user_id, data_type)
    items_by_id = {item['id']: item for item in index_data}
    
    original_ids_set = set(items_by_id.keys())
    received_ids_set = set(ordered_ids)

    if original_ids_set != received_ids_set:
        return jsonify({"error": "Reorder failed: ID mismatch."}), 400

    new_ordered_index = [items_by_id[item_id] for item_id in ordered_ids]
    
    write_index(user_id, data_type, new_ordered_index)
    return jsonify({"message": f"{data_type.capitalize()}s reordered successfully."}), 200

def delete_all_items(user_id, data_type):
    index_data = read_index(user_id, data_type)
    _, content_dir, _ = _get_paths(user_id, data_type)

    for item in index_data:
        if item.get('content_path'):
            content_file_to_delete = os.path.join(content_dir, item['content_path'])
            if os.path.exists(content_file_to_delete):
                try:
                    os.remove(content_file_to_delete)
                except OSError as e:
                    current_app.logger.error(f"Error deleting file {content_file_to_delete}: {e}")

    write_index(user_id, data_type, [])
    return jsonify({"message": f"All {data_type}s deleted successfully."}), 200

def get_index_data(user_id, data_type):
    _, _, index_file = _get_paths(user_id, data_type)
    try:
        with open(index_file, 'r', encoding='utf-8') as f:
            data = json.load(f)
        return jsonify(data)
    except FileNotFoundError:
        return jsonify({"error": f"{data_type.capitalize()} index file not found."}), 404
    except json.JSONDecodeError:
        return jsonify({"error": f"Error reading {data_type} index data."}), 500

def get_content_file(user_id, data_type, filename):
    from flask import send_from_directory
    if ".." in filename or filename.startswith(("/", "\\")):
        return jsonify({"error": "Invalid filename."}), 400
    
    _, content_dir, _ = _get_paths(user_id, data_type)
    directory_to_serve_from = os.path.abspath(content_dir)
    
    return send_from_directory(directory_to_serve_from, filename, mimetype='text/plain; charset=utf-8')
