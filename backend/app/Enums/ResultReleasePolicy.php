<?php

namespace App\Enums;

enum ResultReleasePolicy: string
{
    case Immediate = 'immediate';
    case AfterExamCloses = 'after_exam_closes';
    case Manual = 'manual';
}
