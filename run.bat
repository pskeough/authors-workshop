@echo on
echo "Installing/updating dependencies..."
C:\Users\pskeo\AppData\Local\Microsoft\WindowsApps\PythonSoftwareFoundation.Python.3.13_qbz5n2kfra8p0\python.exe -m pip install -r requirements.txt

echo "Starting the application with auto-reload..."
C:\Users\pskeo\AppData\Local\Microsoft\WindowsApps\PythonSoftwareFoundation.Python.3.13_qbz5n2kfra8p0\python.exe app.py

PAUSE