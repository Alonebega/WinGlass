# GitHub repository setup and EXE download

The current GitHub connector can read and write files in repositories that already exist, but it does not expose the GitHub **Create repository** endpoint. Create an empty repository named `WinGlass` under the `Alonebega` account, then push this project to its `main` branch.

Recommended repository settings:
- Visibility: **Private** unless you explicitly want the source public.
- Initialize with README: **Off** (this project already includes one).
- Add .gitignore/license: **Off** (the project already includes `.gitignore`; choose a license later if publishing publicly).

After pushing the project:
1. Open the repository's **Actions** tab.
2. Enable Actions if GitHub asks.
3. Run **Windows build** using **Run workflow**, or push a commit to `main`.
4. Wait for the workflow to finish successfully.
5. Open the successful run and download the `WinGlass-win-x64` artifact.
6. Extract the ZIP and run `WinGlass.exe`.

The published application is self-contained for the .NET runtime. The target Windows PC still needs the Microsoft Edge WebView2 Evergreen Runtime. A successful CI build is not the same as a full functional/security test on a physical Windows machine.
