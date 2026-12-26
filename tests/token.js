export const token = (label = 'test', seconds = 600) => `h.${btoa(JSON.stringify({sub: label, exp: Math.floor(Date.now() / 1000) + seconds}))}.s`;
