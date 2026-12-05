import { useMemo } from 'react'
import { useTheme } from '@/lib/theme/theme'

export interface ChartThemePalette {
  primary: string
  secondary: string
  warning: string
  danger: string
  grid: string
  axis: string
  cursor: string
  tooltipBg: string
  tooltipBorder: string
  tooltipInk: string
}

export function useChartTheme(): ChartThemePalette {
  const { resolvedTheme } = useTheme()

  return useMemo(() => {
    if (resolvedTheme === 'dark') {
      return {
        primary: '#6D8BFF',
        secondary: '#2BB694',
        warning: '#E0A44C',
        danger: '#EB6B65',
        grid: '#2B3342',
        axis: '#A6B0C2',
        cursor: '#202735',
        tooltipBg: '#181E28',
        tooltipBorder: '#3B4659',
        tooltipInk: '#F2F4F7',
      }
    }

    return {
      primary: '#3157E8',
      secondary: '#0F6B56',
      warning: '#B7791F',
      danger: '#B4322C',
      grid: '#E4E7E4',
      axis: '#5A6478',
      cursor: '#F1F3F1',
      tooltipBg: '#FFFFFF',
      tooltipBorder: '#CFD4CF',
      tooltipInk: '#17202E',
    }
  }, [resolvedTheme])
}
