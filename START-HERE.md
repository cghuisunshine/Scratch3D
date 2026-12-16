# PenForm Costume Studio

Extract the ZIP and open index.html in a modern desktop browser. For GitHub Pages, upload the extracted files together in the publishing folder with index.html at its root. No build step is required. The default converter runs entirely in your browser. Optional AI reconstruction uses a remote endpoint.

## Edward and Sketchfab

Choose **Edward → Open 3D model** under **Try a sample**. Select **Engine only** or **Engine, tender and coach** in Model settings. Both print models work offline. Scale the train with **Longest side**, then choose **Download STL**. The wheels and couplers are fixed. Check supports and small details in your slicer.

The reference is [Edward the Blue Engine](https://sketchfab.com/3d-models/edward-the-blue-engine-fc463b4b7b9549aa92d9ec57206e729a) by Sea Land Air, based on a model by james_ae86, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). PenForm’s adaptations use hand-fitted dimensions, simplified details, solid wheels, a raised number and joined components. Retain this credit, source, license and modification notice when sharing. The original mesh and textures are hosted on Sketchfab. Run `python3 build-edward.py` with the same Python dependencies as the Thomas builder to regenerate the offline meshes.

**Import project → Sketchfab model URL** opens the official online viewer. Loading it contacts Sketchfab. Choose **Align side view** for Edward or rotate another model manually. **Use view in Costume studio** captures one image for Smart 3D, optional AI reconstruction, relief or silhouette. A captured image cannot preserve all the details of a 3D mesh.

For the original geometry, sign in on Sketchfab, download an available GLB and select **Import downloaded GLB**, or drop it onto the page. PenForm reads static, uncompressed, self-contained GLB 2.0 triangle meshes under 32 MB and up to 250,000 faces. The preview uses base colours and omits textures and animation. STL export preserves separate parts and open surfaces. Review and repair the result before printing.

## Build a model from artwork

Choose **Import project** and open an SB3, SVG or PNG. Under **Model settings → Conversion**, choose **Smart 3D** or **Smart 3D with AI** for any imported project. Pen projects open in **Pen drawing** mode. Switching to Smart 3D uses the traced strokes. To use a saved sprite costume instead, select it in Costume studio. Choose **Pen drawing** to return to the original paths. For other projects **Smart 3D** estimates a solid from the current costumes of up to eight nearby sprites. It skips stage backdrops and thumbnails. Use **Costume studio** to change the selection, align layers, or remove a white background. Use **Build 3D model** to recalculate the parts. Rebuilding replaces component edits.

Compare **Artwork** with **3D model**. Drag to rotate. Open **Edit components**, select a part to highlight it in amber, adjust its shape, dimensions, position or rotation, then choose **Apply edits**. Use **Reset part** to restore that estimate. X points right, Y runs into the image, and Z points up. Mirroring repeats the part at the opposite Y offset. Dimensions use a 100-unit drawing. **Longest side** scales the final model in millimetres.

Smart 3D uses local colour and outline analysis. It estimates unseen sides using symmetry, recognises simple shapes and paired wheels, and can approximate a locomotive from its side profile. Complex scenes, fine features, gradients and overlapping objects can produce inaccurate parts. Parts that overlap are combined. Check the warnings for separate surfaces, adjust positions to join loose pieces, and check the STL in a slicer. The mesh budget is 250,000 triangles. Choose **Relief from dark areas** or **Flat silhouette** in Costume studio for flat-backed work.

## Use another AI with your Scratch project

Open **☰ → Copy prompt + build-train.py**. Paste the message into an AI that can run Python, attach your own SB3, and send it there. The message includes the modeling instructions and full Python reference. The button works offline and leaves your project and endpoint settings out of the clipboard. If clipboard access is blocked, copy the selected text manually.

After editing `modeling-prompt.md` or `build-train.py`, run `python3 build-prompt.py` and include the updated bundle and page in your deployment.

## Optional Smart 3D with AI

Open **☰ → AI settings** to save an endpoint in this browser. No endpoint is preconfigured. To forget a saved address, clear the field and save again. Use a trusted HTTPS endpoint or a local development server. Keep credentials on the server.

Select **Smart 3D with AI** under Model settings or in Costume studio, or choose **Refine with AI** on a generated model. Review the image. The service address appears only in AI settings. Add optional instructions such as “Include two cab windows, mirrored wheels and raised connecting rods.” **Send & build** sends a flattened JPEG and modeling instructions including your notes. The Scratch archive, scripts, audio and original file name stay local. Cancelling after sending stops the browser waiting but cannot recall the image.

AI estimates can omit details or introduce loose parts. Open **Edit components** to correct the result. **Cut opening** removes a volume, for example a window through the cab. Editing, switching between cached versions and exporting the STL run locally. Rebuilding from Costume studio starts a new set of versions.

### Endpoint contract

The endpoint must accept cross-origin JSON POST requests from the page. PenForm sends the JSON fields `message`, `image` (base64 JPEG without a data URL prefix), `mime_type` and `filename`. Return a JSON object containing `parts` or a `response` field containing that object or its JSON string. The prompt specifies component coordinates, shapes and colours. The browser validates up to 48 components and constructs a mesh locally. AI builds start at 108 samples along the longest axis, compared with 64 offline, and reduce resolution as needed to fit the 250,000-triangle budget.

## Try a train

Choose **Thomas** under **Try a sample** to open the hand-built preset. Import the supplied Thomas.sb3 to start in Smart 3D. Switch between these interpretations and **Costume relief** using **Thomas model**. Drag to inspect the freestanding train from all sides, including underneath. Use **Longest side** to scale the entire model. The default length is 80 mm. The six wheels and connecting rods are fixed. **Download STL** exports one solid without preview colours. Check supports under the chassis, roof and buffers in your slicer.

The freestanding preset is based on Thomas V2 and Wheels V2. Its width and unseen surfaces are estimates. To make a flat-backed version, choose **Costume relief** under **Thomas model**, then open **Costume studio**. Changes to layers and generated components leave the hand-built preset unchanged.

With Thomas selected, **Get sample .sb3** downloads the original Scratch project. **Try costume studio** still opens the simpler yard locomotive.

The page uses thomas.js for the original costume artwork and train-mesh.js for the solid. Keep both alongside index.html. To rebuild the artwork from Thomas.sb3, run `python3 build-thomas.py`. The preset matches the two original V2 costume asset IDs in editor.js. To change the solid, edit build-train.py and run it with manifold3d 4, numpy and trimesh installed.

## What the model represents

Use SVG or PNG artwork, or select saved sprite costumes from a Scratch project. Combine up to eight parts. Silhouettes have uniform thickness. Reliefs use shading to vary the height. Saved costumes can be individual pieces or slices. The studio reads saved artwork. It does not replay animation. Smart 3D estimates depth, while relief and silhouette use a flat back. For drawings made with the Scratch Pen, use the separate Pen workflow.

Ten backed models from Scratch projects 888302188, 1065961608 and 534467955 passed software checks for closed geometry, consistent face orientation and positive volume. No physical print has been verified. The Thomas example includes the supplied Thomas.sb3 and its costume artwork.
