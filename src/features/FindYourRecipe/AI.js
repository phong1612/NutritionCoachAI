import { requestAi } from '../../services/aiRequests'

export async function getRecipeFromChef(ingredients, options) {
    return requestAi('/api/recipe', { ingredients }, options)
}

