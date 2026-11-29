import type { ComponentType, SVGProps } from 'react'

import Adc from './roles/adc.svg?react'
import Broadcast from './roles/broadcast.svg?react'
import Coach from './roles/coach.svg?react'
import Jungle from './roles/jungle.svg?react'
import Manager from './roles/manager.svg?react'
import Mid from './roles/mid.svg?react'
import Substitute from './roles/substitute.svg?react'
import Support from './roles/support.svg?react'
import Top from './roles/top.svg?react'

type SvgProps = Omit<SVGProps<SVGSVGElement>, 'ref'>

export const ROLE_ICONS = {
    'adc': Adc,
    'analyst': Coach,
    'bot': Adc,
    'bottom': Adc,
    'broadcast talent': Broadcast,
    'caster': Broadcast,
    'coach': Coach,
    'journalist': Broadcast,
    'jungle': Jungle,
    'manager': Manager,
    'mid': Mid,
    'middle': Mid,
    'owner': Manager,
    'streamer': Broadcast,
    'sub': Substitute,
    'substitute': Substitute,
    'support': Support,
    'top': Top,
    'utility': Support,
} satisfies Record<string, ComponentType<SvgProps>>

export const ROLE_ICON_KEYS = Object.keys(ROLE_ICONS)
