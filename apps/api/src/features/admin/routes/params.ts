import { z } from 'zod'

import { pathParams } from '../../../middleware/validate.ts'

export const idParam = pathParams(
    z.object({ id: z.coerce.number().int().positive() }),
    'Invalid id'
)
