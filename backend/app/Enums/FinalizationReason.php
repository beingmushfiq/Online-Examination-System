<?php

namespace App\Enums;

enum FinalizationReason: string
{
    case Manual = 'manual';
    case ClientTimer = 'client_timer';
    case DeadlineJob = 'deadline_job';
    case Reconciliation = 'reconciliation';
}
