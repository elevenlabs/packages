---
"@elevenlabs/client": patch
---

On the web, ending a voice session now always removes the visibility listener and releases the wake lock, even if detaching the input or output fails first. When several teardown steps fail, the error is an `AggregateError` with every failure, where the runtime supports it.
