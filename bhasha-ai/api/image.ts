        body: JSON.stringify(
          cfModel.includes('flux-1-schnell')
            ? { prompt: refinedPrompt.slice(0, 2000), steps: 4 }
            : { prompt: refinedPrompt, width: dims.width, height: dims.height }
        ),
