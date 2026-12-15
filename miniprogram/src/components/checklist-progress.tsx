import { Text, View } from '@tarojs/components';
import ActionButton from './ui-button';
import { ResetSymbol } from './manage-symbol';
import './checklist-progress.css';

export default function ChecklistProgress({ total, completed, disabled, onClear }: { total: number; completed: number; disabled?: boolean; onClear: () => void }) {
  if (!total) return null;
  return <View className='checklist-progress'>
    <View className='checklist-progress-heading'><Text className='checklist-progress-count'>已完成 {completed} / {total}</Text><ActionButton appearance='quiet' size='compact' className='checklist-progress-clear' disabled={disabled || !completed} onClick={onClear}><ResetSymbol /><Text>取消全部勾选</Text></ActionButton></View>
    <View className='checklist-progress-track' role='progressbar' ariaLabel='清单完成进度' aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed}><View className='checklist-progress-fill' style={{ width: `${completed / total * 100}%` }} /></View>
  </View>;
}
