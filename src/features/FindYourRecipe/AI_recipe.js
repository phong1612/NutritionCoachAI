
import { requestAi } from '../../services/aiRequests'

export async function getRecipeFromMistral(ingredientsArr, options) {
    const data = await requestAi('/api/recipe', { ingredients: ingredientsArr }, options)
    return data.recipe
}