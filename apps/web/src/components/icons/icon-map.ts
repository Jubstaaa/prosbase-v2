import type { ComponentType } from 'react'

import type { SvgProps } from './svg-props.ts'

import { ArrowBottom, ArrowRight } from './chevron-icons.tsx'
import AllRoles from './svg/all-roles.svg?react'
import Baron from './svg/baron.svg?react'
import Champions from './svg/champions.svg?react'
import ChevronDoubleRight from './svg/chevron-double-right.svg?react'
import Clock from './svg/clock.svg?react'
import Dragon from './svg/dragon.svg?react'
import Ghosts from './svg/ghosts.svg?react'
import Gold from './svg/gold.svg?react'
import Hamburger from './svg/hamburger.svg?react'
import Inhibitor from './svg/inhibitor.svg?react'
import KillParticipation from './svg/kill-participation.svg?react'
import Leaderboard from './svg/leaderboard.svg?react'
import Leagues from './svg/leagues.svg?react'
import Minion from './svg/minion.svg?react'
import Patch from './svg/patch.svg?react'
import Plus from './svg/plus.svg?react'
import Probuilds from './svg/probuilds.svg?react'
import Pros from './svg/pros.svg?react'
import Rank from './svg/rank.svg?react'
import RiftHerald from './svg/rift-herald.svg?react'
import Score from './svg/score.svg?react'
import Search from './svg/search.svg?react'
import Streams from './svg/streams.svg?react'
import Teams from './svg/teams.svg?react'
import Tower from './svg/tower.svg?react'
import Vision from './svg/vision.svg?react'
import VoidGrub from './svg/void-grub.svg?react'
import World from './svg/world.svg?react'

export const ICONS = {
    'all-roles': AllRoles,
    'arrow-bottom': ArrowBottom,
    'arrow-right': ArrowRight,
    'baron': Baron,
    'champions': Champions,
    'chevron-double-right': ChevronDoubleRight,
    'clock': Clock,
    'dragon': Dragon,
    'ghosts': Ghosts,
    'gold': Gold,
    'hamburger': Hamburger,
    'inhibitor': Inhibitor,
    'kill-participation': KillParticipation,
    'leaderboard': Leaderboard,
    'leagues': Leagues,
    'minion': Minion,
    'patch': Patch,
    'plus': Plus,
    'probuilds': Probuilds,
    'pros': Pros,
    'rank': Rank,
    'region': AllRoles,
    'rift-herald': RiftHerald,
    'score': Score,
    'search': Search,
    'streams': Streams,
    'teams': Teams,
    'tower': Tower,
    'vision': Vision,
    'void-grub': VoidGrub,
    'world': World,
} satisfies Record<string, ComponentType<SvgProps>>

export type IconType = keyof typeof ICONS

export const ICON_TYPES = Object.keys(ICONS) as IconType[]
