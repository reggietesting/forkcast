export type NutrientKey =
  | 'kcal'
  | 'protein'
  | 'fat'
  | 'carbs'
  | 'fiber'
  | 'sugar'
  | 'satFat'
  | 'sodium'
  | 'cholesterol'
  | 'potassium'
  | 'calcium'
  | 'iron'
  | 'vitC'
  | 'vitD'
  | 'vitA'
  | 'magnesium'
  | 'caffeine'
  | 'alcohol'

export type Nutrients = Partial<Record<NutrientKey, number>>

export type Serving = { label: string; grams: number }

export type FoodSource = 'local' | 'usda' | 'off' | 'custom' | 'recipe' | 'quick' | 'restaurant'

export type Food = {
  id: string
  name: string
  brand?: string
  source: FoodSource
  per100: Nutrients
  servings: Serving[]
  gramsKnown: boolean
  barcode?: string
}

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks'

export type Portion = {
  food: Food
  grams: number
  servingLabel: string
  qty: number
}

export type DiaryEntry = Portion & {
  id: string
  date: string
  meal: Meal
  time: number
}

export type Sex = 'male' | 'female'

export type Profile = {
  sex: Sex
  birthYear: number
  heightCm: number
  activity: number
  units: 'metric' | 'imperial'
}

export type GoalMode = 'cut' | 'maintain' | 'bulk'

export type Goals = {
  mode: GoalMode
  rateKgPerWeek: number
  targetWeightKg?: number
  calorieOverride?: number
  proteinGPerKg: number
  fatPct: number
  proteinOverride?: number
  carbsOverride?: number
  fatOverride?: number
  adaptive: boolean
  weeklyBudget: boolean
  bankDays: number[]
  bankPerDay: number
  eatBackExercisePct: number
  waterMl: number
  stepsGoal: number
  fastingHours: number
}

export type DayFlag = 'refeed' | 'dietBreak'

export type WeightEntry = { date: string; kg: number }

export type Measurement = {
  date: string
  waistCm?: number
  hipsCm?: number
  chestCm?: number
  armCm?: number
  thighCm?: number
  neckCm?: number
  bodyFatPct?: number
}

export type PhotoPose = 'front' | 'side' | 'back'

export type ProgressPhoto = { id: string; date: string; pose: PhotoPose }

export type Exercise = { id: string; date: string; name: string; kcal: number; minutes: number }

export type HealthDay = { steps?: number; activeKcal?: number; workoutMinutes?: number; importedAt: number }

export type Fast = { start: number; end: number; targetHours: number }

export type SavedMeal = { id: string; name: string; items: Portion[]; chain?: string }

export type Recipe = {
  id: string
  name: string
  servings: number
  items: Portion[]
  cookedGrams?: number
  notes?: string
}

export type PlanItem = Portion & { id: string; meal: Meal }

export type GroceryItem = { id: string; text: string; checked: boolean }

export type Theme = 'moonlight' | 'darkhour' | 'crimson' | 'daylight'

export type Motion = 'full' | 'quick' | 'off'

export type ArtSettings = { bg?: number; portrait?: number; portraitOpacity: number; bgDim: number }

export type AppState = {
  version: number
  onboarded: boolean
  profile: Profile
  goals: Goals
  diary: DiaryEntry[]
  dayFlags: Record<string, DayFlag>
  weights: WeightEntry[]
  measurements: Measurement[]
  photos: ProgressPhoto[]
  water: Record<string, number>
  exercise: Exercise[]
  health: Record<string, HealthDay>
  fasting: { active?: { start: number; targetHours: number }; history: Fast[] }
  savedMeals: SavedMeal[]
  customFoods: Food[]
  recipes: Recipe[]
  plan: Record<string, PlanItem[]>
  grocery: GroceryItem[]
  favorites: string[]
  notes: Record<string, string>
  settings: { theme: Theme; motion: Motion; usdaKey: string; lastBackupAt?: number; art: ArtSettings }
}
