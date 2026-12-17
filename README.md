# Capture by Neubofy

Capture creates private photo-request links. A recipient submits a photo, and the photo with available browser capture details is encrypted for the matching request key.

Request keys are stored locally in the browser that created the request. The private key is not included in the shareable link. Export a backup before clearing browser data or changing devices.

**Photo submission:** Android Chrome and Safari on iPhone or iPad.

**Important limitation:** Browser camera, device and location APIs cannot prove which physical camera took a photo, verify a scene, or guarantee that metadata is genuine. Capture is not a certified evidence or identity-verification system.

## WebMCP

On compatible browsers with the experimental WebMCP API enabled, Capture registers a `create_capture_request` browser tool. It creates the request in the current browser and returns the shareable link. The private decryption key remains in local browser storage. Browsers without WebMCP continue to use the normal form.

WebMCP is an evolving browser API, not a hosted MCP server.

A Neubofy product · Developed by Pawan Washudev  
[Neubofy](https://neubofy.in) · [Product support](mailto:support@nebofy.in)
