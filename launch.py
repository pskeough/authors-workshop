import sys
import subprocess
import importlib.util
from threading import Timer
import webbrowser

# List of required packages
required_packages = ['Flask', 'requests']

def check_and_install_packages(packages):
    """
    Checks if the required packages are installed and installs them if they are not.
    """
    missing_packages = []
    for package in packages:
        # A more reliable way to check for packages without using pkg_resources
        spec = importlib.util.find_spec(package.split('==')[0])
        if spec is None:
            missing_packages.append(package)

    if missing_packages:
        print(f"Missing packages: {', '.join(missing_packages)}. Installing...")
        try:
            # Use sys.executable to ensure pip is from the correct python environment
            subprocess.check_call([sys.executable, '-m', 'pip', 'install', *missing_packages])
            print("All required packages are now installed.")
        except subprocess.CalledProcessError as e:
            print(f"Error installing packages: {e}")
            print("Please install the packages manually and run the launcher again.")
            sys.exit(1)
    else:
        print("All required packages are already installed.")

def open_browser():
    """Opens the default web browser to the app's URL."""
    webbrowser.open_new('http://127.0.0.1:5000/')

if __name__ == '__main__':
    check_and_install_packages(required_packages)

    # Now that packages are installed, we can import the app
    print("Starting the application...")
    try:
        from app import app
    except ImportError as e:
        print(f"Failed to import the Flask app from app.py: {e}")
        print("Please ensure app.py is in the same directory and is correctly formatted.")
        sys.exit(1)


    # Use a timer to open the web browser 1 second after the app starts
    Timer(1, open_browser).start()
    
    # Run the Flask app
    # The reloader is disabled to prevent the browser from opening twice.
    app.run(host='0.0.0.0', port=5000, debug=False, use_reloader=False)