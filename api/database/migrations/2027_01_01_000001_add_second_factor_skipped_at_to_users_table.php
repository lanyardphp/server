<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // When the person chose to go on without a second factor, where the
        // server makes one optional (lanyard.optional_second_factor).
        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('second_factor_skipped_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('second_factor_skipped_at'));
    }
};
