"""Build the installable archive using only the Python standard library."""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
versions = json.loads((root / "versions.json").read_text(encoding="utf-8"))
if versions[manifest["version"]] != manifest["minAppVersion"]:
    raise ValueError("Update versions.json before packaging")

output = root / "dist" / "live.zip"
output.parent.mkdir(exist_ok=True)
files = ("manifest.json", "main.js", "styles.css", "LICENSE")
with ZipFile(output, "w", ZIP_DEFLATED) as archive:
    for name in files:
        archive.write(root / name, manifest["id"] + "/" + name)
with ZipFile(output) as archive:
    for name in files:
        if archive.read(manifest["id"] + "/" + name) != (root / name).read_bytes():
            raise ValueError(name)
print(output)

